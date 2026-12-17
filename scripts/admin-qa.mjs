// Temporary local QA helper for the admin SPA (Edge + CDP).
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'shots');
const profile = path.join(root, '.edge-profile-admin');
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const base = 'http://localhost:4321';
const port = 9335;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(outDir, { recursive: true });
// Always start from a logged-out browser so the login flow is actually exercised.
rmSync(profile, { recursive: true, force: true });

const env = Object.fromEntries(
  readFileSync(path.join(root, '.env'), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.includes('=') && !line.trim().startsWith('#'))
    .map((line) => {
      const index = line.indexOf('=');
      return [line.slice(0, index), line.slice(index + 1)];
    }),
);

const browser = spawn(edge, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', '--mute-audio',
  '--remote-allow-origins=*', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--window-size=1440,1000', 'about:blank',
], { stdio: 'ignore' });

async function waitForBrowser() {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return;
    } catch {}
    await sleep(250);
  }
  throw new Error('browser did not start');
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 0;
    const pending = new Map();
    let api;
    ws.addEventListener('open', () => resolve(api));
    ws.addEventListener('error', () => reject(new Error('ws failed')));
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(JSON.stringify(msg.error)));
        else res(msg.result);
      }
    });
    api = {
      send(method, params = {}) {
        return new Promise((res, rej) => {
          const id = ++nextId;
          pending.set(id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
        });
      },
      close() { ws.close(); },
    };
  });
}

let cdp;
const evaluate = async (expression, awaitPromise = false) => {
  const result = await cdp.send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
};
const waitUntil = async (expression, timeout = 10000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await evaluate(expression)) return true;
    await sleep(150);
  }
  return false;
};
const screenshot = async (name) => {
  await sleep(300);
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(shot.data, 'base64'));
  console.log('saved', name);
};

try {
  await waitForBrowser();
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  cdp = await connect(target.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: base + '/admin/' });
  await sleep(1200);

  console.log('login card:', await waitUntil(`Boolean(document.querySelector('.login-card'))`, 12000));
  await screenshot('admin-login');

  const fill = await evaluate(`(() => {
    const set = (selector, value) => {
      const el = document.querySelector(selector);
      if (!el) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    };
    return { u: set('#login-username', 'admin'), p: set('#login-password', ${JSON.stringify(env.ADMIN_PASSWORD || '')}) };
  })()`);
  console.log('filled:', fill);
  await evaluate(`document.querySelector('.login-submit').click()`);
  console.log('logged in:', await waitUntil(`Boolean(document.querySelector('.admin-app'))`, 12000));
  console.log('list loaded:', await waitUntil(`Boolean(document.querySelector('.item-row') || document.querySelector('.admin-empty'))`, 12000));
  await screenshot('admin-articles');

  await evaluate(`document.querySelector('.admin-nav__item')?.click()`);
  await sleep(500);
  await screenshot('admin-articles-again');

  await evaluate(`document.querySelector('.item-row .btn')?.click()`);
  console.log('editor opened:', await waitUntil(`Boolean(document.querySelector('.editor-card'))`, 12000));
  await screenshot('admin-article-editor');

  // End-to-end UI flow: back to the list, create a temporary article, then delete it.
  await evaluate(`document.querySelector('.editor-head .btn')?.click()`);
  await waitUntil(`Boolean(document.querySelector('.list-search'))`, 8000);
  await evaluate(`Array.from(document.querySelectorAll('.btn')).find((el) => el.textContent.includes('新建文章'))?.click()`);
  await waitUntil(`Boolean(document.querySelector('.markdown-editor__textarea'))`, 8000);
  const created = await evaluate(`(() => {
    const setInput = (selector, value) => {
      const el = document.querySelector(selector);
      if (!el) return false;
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    };
    return [
      setInput('#admin-field-blog-slug', 'admin-ui-test'),
      setInput('#admin-field-blog-title', '后台界面测试文章'),
      setInput('#admin-field-blog-summary', '这条内容是通过后台界面创建的。'),
      setInput('#admin-field-blog-tags', '测试, 界面'),
      setInput('.markdown-editor__textarea', '## 界面创建\\n\\n内容。'),
    ];
  })()`);
  console.log('filled new article:', created);
  await evaluate(`document.querySelector('.form-actions .btn--primary').click()`);
  const articleAppeared = await waitUntil(
    `Boolean(Array.from(document.querySelectorAll('.item-row__slug')).find((el) => el.textContent.trim() === 'admin-ui-test'))`,
    12000,
  );
  console.log('new article appears in list:', articleAppeared);
  await screenshot('admin-article-after-create');
  await evaluate(`(() => {
    window.confirm = () => true;
    const row = Array.from(document.querySelectorAll('.item-row')).find((item) => item.querySelector('.item-row__slug')?.textContent.trim() === 'admin-ui-test');
    row?.querySelector('.btn--danger-ghost')?.click();
    return Boolean(row);
  })()`);
  const articleGone = await waitUntil(
    `!Array.from(document.querySelectorAll('.item-row__slug')).find((el) => el.textContent.trim() === 'admin-ui-test')`,
    12000,
  );
  console.log('temporary article deleted from list:', articleGone);

  await evaluate(`Array.from(document.querySelectorAll('.admin-nav__item')).find((el) => el.textContent.includes('作品'))?.click()`);
  await sleep(700);
  await screenshot('admin-works');

  await evaluate(`Array.from(document.querySelectorAll('.admin-nav__item')).find((el) => el.textContent.includes('个人资料'))?.click()`);
  await sleep(700);
  await waitUntil(`Boolean(document.querySelector('#admin-field-profile-name'))`, 8000);
  await screenshot('admin-profile');
  await evaluate(`document.querySelector('.section-head .btn--primary')?.click()`);
  const profileSaved = await waitUntil(
    `Boolean(document.querySelector('.admin-notice--ok')?.textContent.includes('个人资料已保存'))`,
    8000,
  );
  console.log('profile save through UI:', profileSaved);

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await sleep(700);
  await screenshot('admin-profile-mobile');

  cdp.close();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  try { spawn('taskkill', ['/pid', String(browser.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
  await sleep(300);
  process.exit(process.exitCode || 0);
}
