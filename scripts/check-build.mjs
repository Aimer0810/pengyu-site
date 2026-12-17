// Sanity checks for the prerendered public pages in dist/client/.
// Admin and API routes are server-rendered, so they are intentionally not in this HTML list.
// Usage: node scripts/check-build.mjs (after `npm run build`)
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist', 'client');

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full)));
    else files.push(full);
  }
  return files;
}

async function exists(file) {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

function resolveInternal(href) {
  const clean = href.split('#')[0].split('?')[0];
  if (clean === '') return null;
  let decoded = clean;
  try {
    decoded = decodeURIComponent(clean);
  } catch {}
  const relative = decoded.replace(/^\//, '');
  const target = path.join(dist, relative);
  if (clean.endsWith('/')) return path.join(target, 'index.html');
  if (path.extname(relative)) return target;
  return path.join(target, 'index.html');
}

const files = (await walk(dist)).filter((file) => file.endsWith('.html'));
const problems = [];
let checkedLinks = 0;
let checkedImages = 0;

for (const file of files) {
  const rel = path.relative(dist, file);
  const html = await readFile(file, 'utf8');
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));

  for (const match of html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)) {
    const href = match[1];
    if (/^(?:https?:|mailto:|tel:|javascript:)/.test(href)) continue;
    if (href.startsWith('#')) {
      const id = href.slice(1);
      if (id && !ids.has(id) && !ids.has(decodeURIComponent(id))) {
        problems.push(`${rel}: missing same-page anchor #${id}`);
      }
      continue;
    }
    if (!href.startsWith('/')) continue;
    checkedLinks += 1;
    const target = resolveInternal(href);
    if (target && !(await exists(target))) problems.push(`${rel}: broken link ${href}`);
  }

  for (const match of html.matchAll(/<img\b[^>]*>/g)) {
    checkedImages += 1;
    const tag = match[0];
    const alt = tag.match(/\balt="([^"]*)"/);
    if (!alt || alt[1].trim() === '') problems.push(`${rel}: image without alt`);
    const src = tag.match(/\bsrc="([^"]+)"/);
    if (src && src[1].startsWith('/')) {
      const target = path.join(dist, decodeURIComponent(src[1].split('?')[0]));
      if (!(await exists(target))) problems.push(`${rel}: missing image ${src[1]}`);
    }
  }

  if (!/<html[^>]*\blang="zh-CN"/.test(html)) problems.push(`${rel}: missing lang=zh-CN`);
  if (!/<title>[^<]+<\/title>/.test(html)) problems.push(`${rel}: missing title`);
  if (!/<meta name="description" content="[^"]+"/.test(html)) problems.push(`${rel}: missing description`);
  if (!/<link rel="canonical" href="https?:\/\//.test(html)) problems.push(`${rel}: missing canonical`);
  if (!/<meta property="og:image" content="https?:\/\//.test(html)) problems.push(`${rel}: missing og:image`);
  if (!/<meta name="viewport"/.test(html)) problems.push(`${rel}: missing viewport`);
}

console.log(`pages checked: ${files.length}`);
console.log(`internal links checked: ${checkedLinks}`);
console.log(`images checked: ${checkedImages}`);
if (problems.length === 0) {
  console.log('OK — no broken links, missing anchors, missing alt text or missing core meta.');
} else {
  console.log('PROBLEMS:');
  for (const problem of problems) console.log(`- ${problem}`);
  process.exitCode = 1;
}
