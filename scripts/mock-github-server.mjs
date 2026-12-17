// In-memory mock of the small part of the GitHub Contents API the admin uses.
// Used by scripts/test-github-mode.mjs to verify ADMIN_STORE=github without a real token.
// Not used in production.
import crypto from 'node:crypto';
import http from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.MOCK_GITHUB_PORT || 4399);
const token = process.env.MOCK_GITHUB_TOKEN || 'mock-token';
const repo = process.env.MOCK_GITHUB_REPO || 'mock/repo';
const branch = process.env.MOCK_GITHUB_BRANCH || 'main';

const files = new Map();
const commits = [];
let shaCounter = 0;

function makeSha(content) {
  shaCounter += 1;
  return crypto.createHash('sha1').update(content).update(String(shaCounter)).digest('hex');
}

async function walk(relative) {
  const target = path.join(root, relative);
  let entries;
  try {
    entries = await readdir(target, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const rel = path.posix.join(relative, entry.name);
    if (entry.isDirectory()) await walk(rel);
    else if (entry.isFile()) await seed(rel);
  }
}

async function seed(relative) {
  try {
    const content = await readFile(path.join(root, relative));
    files.set(relative, { content, sha: makeSha(content) });
  } catch {
    // Missing optional files are fine.
  }
}

await walk('src/content');
await seed('src/data/site.json');
await seed('src/assets/profile-photo.webp');

function send(res, status, body, headers = {}) {
  const payload = body === undefined ? '' : typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...headers,
  });
  res.end(payload);
}

function notFound(res) {
  send(res, 404, { message: 'Not Found' });
}

function repoFromPath(pathname) {
  const match = pathname.match(/^\/repos\/([^/]+)\/([^/]+)\/(contents|git\/blobs)(?:\/(.*))?$/);
  if (!match) return null;
  return {
    owner: decodeURIComponent(match[1]),
    name: decodeURIComponent(match[2]),
    kind: match[3],
    path: (match[4] ?? '')
      .split('/')
      .filter(Boolean)
      .map((part) => decodeURIComponent(part))
      .join('/'),
  };
}

function fileJson(repoPath, entry) {
  return {
    type: 'file',
    encoding: 'base64',
    size: entry.content.length,
    name: path.posix.basename(repoPath),
    path: repoPath,
    content: entry.content.toString('base64'),
    sha: entry.sha,
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
    if (req.method === 'GET' && url.pathname === '/__state') {
      send(res, 200, {
        repo,
        branch,
        files: [...files.entries()].map(([repoPath, entry]) => ({
          path: repoPath,
          sha: entry.sha,
          size: entry.content.length,
          text: repoPath.endsWith('.md') || repoPath.endsWith('.json') ? entry.content.toString('utf8') : undefined,
        })),
        commits,
      });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/__reset') {
      commits.length = 0;
      send(res, 200, { ok: true });
      return;
    }

    const auth = req.headers.authorization;
    if (auth !== `Bearer ${token}`) {
      send(res, 401, { message: 'Bad credentials' });
      return;
    }

    const target = repoFromPath(url.pathname);
    if (!target || target.owner !== repo.split('/')[0] || target.name !== repo.split('/')[1]) {
      notFound(res);
      return;
    }

    if (req.method === 'GET' && target.kind === 'git/blobs') {
      const entry = [...files.values()].find((item) => item.sha === target.path);
      if (!entry) {
        notFound(res);
        return;
      }
      send(res, 200, { sha: target.path, size: entry.content.length, encoding: 'base64', content: entry.content.toString('base64') });
      return;
    }

    if (target.kind !== 'contents') {
      notFound(res);
      return;
    }

    if (req.method === 'GET') {
      const ref = url.searchParams.get('ref');
      if (ref !== branch) {
        notFound(res);
        return;
      }
      const repoPath = target.path;
      const file = files.get(repoPath);
      if (file) {
        if (String(req.headers.accept ?? '').includes('raw')) {
          res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
          res.end(file.content);
        } else {
          send(res, 200, fileJson(repoPath, file));
        }
        return;
      }
      const prefix = repoPath ? `${repoPath}/` : '';
      const children = [];
      const seen = new Set();
      for (const filePath of files.keys()) {
        if (!filePath.startsWith(prefix)) continue;
        const rest = filePath.slice(prefix.length);
        const first = rest.split('/')[0];
        const childPath = prefix + first;
        if (!first || seen.has(childPath)) continue;
        seen.add(childPath);
        const childFile = files.get(childPath);
        children.push(
          childFile
            ? { type: 'file', name: first, path: childPath, sha: childFile.sha, size: childFile.content.length }
            : { type: 'dir', name: first, path: childPath, sha: 'dir' },
        );
      }
      if (children.length === 0) {
        notFound(res);
        return;
      }
      send(res, 200, children);
      return;
    }

    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    let body;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    } catch {
      send(res, 400, { message: 'Problems parsing JSON' });
      return;
    }
    const repoPath = target.path;
    if (!repoPath) {
      notFound(res);
      return;
    }
    if (body.branch !== undefined && body.branch !== branch) {
      send(res, 422, { message: `Branch ${body.branch} not found` });
      return;
    }

    if (req.method === 'PUT') {
      if (typeof body.content !== 'string' || typeof body.message !== 'string') {
        send(res, 422, { message: 'content and message are required' });
        return;
      }
      const content = Buffer.from(body.content, 'base64');
      const existing = files.get(repoPath);
      if (existing && body.sha !== existing.sha) {
        if (body.sha === undefined) send(res, 422, { message: "Invalid request. 'sha' wasn't supplied." });
        else send(res, 409, { message: `${repoPath} does not match ${body.sha}` });
        return;
      }
      if (!existing && body.sha !== undefined) {
        send(res, 422, { message: "Invalid request. 'sha' wasn't supplied." });
        return;
      }
      const entry = { content, sha: makeSha(content) };
      files.set(repoPath, entry);
      commits.push({ message: body.message, path: repoPath, action: existing ? 'update' : 'create' });
      send(res, existing ? 200 : 201, { content: fileJson(repoPath, entry), commit: { message: body.message } });
      return;
    }

    if (req.method === 'DELETE') {
      const existing = files.get(repoPath);
      if (!existing || body.sha !== existing.sha) {
        send(res, 422, { message: "Invalid request. 'sha' wasn't supplied or does not match." });
        return;
      }
      files.delete(repoPath);
      commits.push({ message: body.message, path: repoPath, action: 'delete' });
      send(res, 200, { content: null, commit: { message: body.message } });
      return;
    }

    send(res, 405, { message: 'Method Not Allowed' });
  } catch (error) {
    console.error('[mock-github]', error);
    send(res, 500, { message: 'Internal mock error' });
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`mock GitHub listening on http://127.0.0.1:${port} (repo ${repo}, branch ${branch}, token ${token})`);
});
