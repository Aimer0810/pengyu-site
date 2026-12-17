// Tiny production static server for Altare App Hosting.
// Altare runs processes, so this serves the prebuilt `dist/` on 0.0.0.0:$PORT.
// Local preview: `npm run build && npm start`.
import http from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const port = Number(process.env.PORT || process.env.APP_PORT || 4321);
const host = '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function safeFile(urlPath) {
  if (urlPath.includes('\0')) return null;
  const relative = urlPath.replace(/^\/+/, '');
  const target = path.resolve(root, relative);
  if (target !== root && !target.startsWith(root + path.sep)) return null;
  return target;
}

function findFile(urlPath) {
  const target = safeFile(urlPath);
  if (!target) return null;
  try {
    const info = statSync(target);
    if (info.isDirectory()) {
      // Directories are served as their index.html (Astro's trailing-slash routes).
      const index = path.join(target, 'index.html');
      if (statSync(index).isFile()) {
        return urlPath.endsWith('/') ? { file: index } : { redirect: `${urlPath}/` };
      }
      return null;
    }
    if (info.isFile()) return { file: target };
  } catch {
    // Not found; fall through to the 404 response.
  }
  return null;
}

function cacheControl(file) {
  if (file.startsWith(path.join(root, '_astro') + path.sep)) {
    return 'public, max-age=31536000, immutable';
  }
  if (/\.(?:png|jpe?g|webp|avif|svg|ico|woff2)$/i.test(file)) return 'public, max-age=3600';
  return 'public, max-age=0, must-revalidate';
}

function sendFile(req, res, file, status = 200) {
  const ext = path.extname(file).toLowerCase();
  const info = statSync(file);
  res.writeHead(status, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': info.size,
    'Cache-Control': cacheControl(file),
    'X-Content-Type-Options': 'nosniff',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = createReadStream(file);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end();
    return;
  }

  let url;
  try {
    url = new URL(req.url || '/', 'http://localhost');
  } catch {
    res.writeHead(400);
    res.end();
    return;
  }

  let urlPath;
  try {
    urlPath = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400);
    res.end();
    return;
  }

  const resolved = findFile(urlPath);
  if (resolved?.redirect) {
    res.writeHead(301, { Location: `${resolved.redirect}${url.search}` });
    res.end();
    return;
  }
  if (resolved?.file) {
    sendFile(req, res, resolved.file);
    return;
  }

  // Multipage site: unknown routes get the real 404 page, not the home page.
  const notFound = path.join(root, '404.html');
  try {
    sendFile(req, res, notFound, 404);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
  }
});

try {
  statSync(path.join(root, 'index.html'));
} catch {
  console.error('dist/index.html not found. Run `npm run build` first.');
  process.exit(1);
}

server.listen(port, host, () => {
  console.log(`pengyu-site serving dist/ on http://${host}:${port}`);
});
