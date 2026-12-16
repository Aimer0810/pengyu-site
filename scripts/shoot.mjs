// Local visual QA helper. Requires a running `astro preview` on :4321 and a
// headless Chromium available on this Windows machine.
// Usage: node scripts/shoot.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'shots');
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const base = 'http://127.0.0.1:4321';
const port = 9333;
const profile = path.join(root, '.edge-profile-shoot');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const targets = [
  { name: 'home', path: '/', dark: true, mobile: true, darkMobile: true, breakpoints: [375, 768, 1024] },
  { name: 'work', path: '/work/', mobile: true },
  { name: 'work-detail', path: '/work/placeholder-project-1/', dark: true },
  { name: 'blog', path: '/blog/', dark: true, mobile: true },
  { name: 'blog-detail', path: '/blog/placeholder-post-1/', dark: true, mobile: true, darkMobile: true },
  { name: 'archive', path: '/blog/archive/' },
  { name: 'category', path: '/blog/category/分类一/' },
  { name: 'tag', path: '/blog/tag/标签一/' },
  { name: 'about', path: '/about/', dark: true, mobile: true },
  { name: '404', path: '/not-a-real-page/' },
];

mkdirSync(outDir, { recursive: true });

const browser = spawn(edge, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--mute-audio',
  '--remote-allow-origins=*',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  '--window-size=1440,900',
  'about:blank',
], { stdio: 'ignore' });

async function waitForBrowser() {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return await res.json();
    } catch {}
    await sleep(250);
  }
  throw new Error('Headless browser did not expose a debugging port.');
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 0;
    const pending = new Map();
    const logs = [];
    let api;

    ws.addEventListener('open', () => resolve(api));
    ws.addEventListener('error', () => reject(new Error('CDP websocket failed.')));
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(JSON.stringify(msg.error)));
        else res(msg.result);
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        const text = (msg.params.args || []).map((arg) => arg.value ?? arg.description ?? '').join(' ');
        if (text) logs.push(`[console.${msg.params.type}] ${text}`);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        logs.push(`[exception] ${msg.params.exceptionDetails?.text ?? 'unknown'}`);
      }
    });

    api = {
      logs,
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

async function capture(cdp, { name, width, height, dark = false, full = false, scrollTo = null }) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: width < 600,
  });
  await sleep(250);
  const toggleTheme = `document.documentElement.dataset.theme = '${dark ? 'dark' : 'light'}';`;
  await cdp.send('Runtime.evaluate', { expression: toggleTheme });
  await sleep(400);

  if (scrollTo !== null) {
    await cdp.send('Runtime.evaluate', {
      expression: `window.scrollTo({ top: ${scrollTo}, behavior: 'instant' });`,
    });
    await sleep(300);
  }

  let clip;
  if (full) {
    const metrics = await cdp.send('Page.getLayoutMetrics');
    const size = metrics.cssContentSize || metrics.contentSize;
    clip = { x: 0, y: 0, width, height: Math.ceil(size.height), scale: 1 };
  }

  const shot = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    captureBeyondViewport: full,
    ...(clip ? { clip } : {}),
  });
  const out = path.join(outDir, `${name}.png`);
  writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log(`saved ${name}.png${full ? ` (${width}x${clip.height})` : ''}`);
}

async function settle(cdp) {
  // Only for QA: force lazy images to load so full-page screenshots and image
  // decode checks do not wait forever on below-the-fold content.
  await cdp.send('Runtime.evaluate', {
    expression: `(() => { document.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; }); return true; })()`,
  });
  await cdp.send('Runtime.evaluate', {
    expression: `Promise.race([document.fonts.ready.then(() => true), new Promise((resolve) => setTimeout(() => resolve(false), 8000))])`,
    awaitPromise: true,
  });
  await cdp.send('Runtime.evaluate', {
    expression: `Promise.race([Promise.all(Array.from(document.images).map((img) => img.decode().catch(() => {}))), new Promise((resolve) => setTimeout(resolve, 8000))])`,
    awaitPromise: true,
  });
}

async function shootTarget(target) {
  const targetInfo = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const cdp = await connect(targetInfo.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: base + target.path });
  await sleep(900);
  console.log(`navigated ${target.path}`);
  try {
    await settle(cdp);
  } catch (err) {
    console.log('settle in complete:', err.message);
  }
  await sleep(1900);

  const runtime = await cdp.send('Runtime.evaluate', {
    expression: `JSON.stringify({
      title: document.title,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      height: document.documentElement.scrollHeight,
      fonts: document.fonts.status,
      images: Array.from(document.images).map((img) => ({ alt: img.alt, complete: img.complete, naturalWidth: img.naturalWidth })),
    })`,
    returnByValue: true,
  });
  console.log(target.name, runtime.result.value);

  await capture(cdp, { name: `${target.name}-desktop`, width: 1440, height: 900, dark: false });
  await capture(cdp, { name: `${target.name}-desktop-full`, width: 1440, height: 900, dark: false, full: true });
  if (target.dark) {
    await capture(cdp, { name: `${target.name}-dark`, width: 1440, height: 900, dark: true });
    await capture(cdp, { name: `${target.name}-dark-full`, width: 1440, height: 900, dark: true, full: true });
  }
  if (target.mobile) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await cdp.send('Page.navigate', { url: base + target.path });
    await sleep(900);
    try {
      await settle(cdp);
    } catch (err) {
      console.log('mobile settle incomplete:', err.message);
    }
    await sleep(1900);
    await capture(cdp, { name: `${target.name}-mobile`, width: 390, height: 844, dark: false });
    await capture(cdp, { name: `${target.name}-mobile-full`, width: 390, height: 844, dark: false, full: true });
    if (target.darkMobile) {
      await capture(cdp, { name: `${target.name}-mobile-dark`, width: 390, height: 844, dark: true });
    }
  }
  if (target.breakpoints) {
    for (const width of target.breakpoints) {
      const height = width < 600 ? 844 : 900;
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
      await cdp.send('Page.navigate', { url: base + target.path });
      await sleep(900);
      try {
        await settle(cdp);
      } catch (err) {
        console.log(`breakpoint ${width} settle incomplete:`, err.message);
      }
      await sleep(1900);
      await capture(cdp, { name: `${target.name}-${width}-full`, width, height, dark: false, full: true });
      const overflowAtWidth = await cdp.send('Runtime.evaluate', {
        expression: `document.documentElement.scrollWidth > document.documentElement.clientWidth`,
        returnByValue: true,
      });
      if (overflowAtWidth.result.value) console.log(`WARNING: horizontal overflow at ${width}px on ${target.name}`);
    }
  }

  const overflow = await cdp.send('Runtime.evaluate', {
    expression: `document.documentElement.scrollWidth > document.documentElement.clientWidth`,
    returnByValue: true,
  });
  if (overflow.result.value) console.log(`WARNING: horizontal overflow on ${target.name}`);
  if (cdp.logs.length) console.log('browser logs:', cdp.logs.join('\n'));
  await cdp.close();
  try { await fetch(`http://127.0.0.1:${port}/json/close/${targetInfo.id}`); } catch {}
}

try {
  await waitForBrowser();
  for (const target of targets) {
    await shootTarget(target);
  }
} catch (err) {
  console.error(err);
} finally {
  try { spawn('taskkill', ['/pid', String(browser.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
  process.exit(0);
}
