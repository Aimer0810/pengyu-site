// QA helper: verifies theme persistence, sticky-note cycling and reduced motion.
// Requires `astro preview` on :4321.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const base = 'http://127.0.0.1:4321';
const port = 9334;
const profile = path.join(root, '.edge-profile-check');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = spawn(edge, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', '--mute-audio',
  '--remote-allow-origins=*', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--window-size=1440,900', 'about:blank',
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

const checks = [];
function check(name, pass, detail = '') {
  checks.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

try {
  await waitForBrowser();
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const cdp = await connect(target.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  const evaluate = async (expression, awaitPromise = false) => {
    const result = await cdp.send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };

  // 1. No stored theme + dark system preference => starts dark.
  await cdp.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'dark' }],
  });
  await cdp.send('Page.navigate', { url: base + '/' });
  await sleep(1500);
  await evaluate('localStorage.clear(); location.reload()');
  await sleep(1800);
  check('system dark preference starts dark', (await evaluate('document.documentElement.dataset.theme')) === 'dark');

  // 2. Toggle to light, verify storage and DOM.
  await evaluate('document.querySelector(".theme-toggle").click()');
  await sleep(300);
  check('toggle switches to light', (await evaluate('document.documentElement.dataset.theme')) === 'light');
  check('choice is persisted', (await evaluate('localStorage.getItem("theme")')) === 'light');
  const icon = await evaluate('getComputedStyle(document.querySelector(".theme-icon-moon")).display');
  check('moon icon visible in light mode', icon !== 'none', `display=${icon}`);

  // 3. Reload and confirm persisted light even when system prefers dark.
  await evaluate('location.reload()');
  await sleep(1600);
  check('stored theme survives reload', (await evaluate('document.documentElement.dataset.theme')) === 'light');

  // 3b. Touch and motion polish: key target, nav hit area, footer anchor, card transition.
  await evaluate('window.scrollTo(0, 0)');
  const targetMetrics = await evaluate(`(() => {
    const key = document.querySelector('.key-button').getBoundingClientRect();
    const nav = document.querySelector('.nav-link');
    const rect = nav.getBoundingClientRect();
    const hitAt = (y) => {
      const el = document.elementFromPoint(rect.left + rect.width / 2, y);
      return el === nav || nav.contains(el);
    };
    const footerLink = document.querySelector('.site-footer__top');
    return {
      keyWidth: key.width,
      keyHeight: key.height,
      navTopHit: hitAt(rect.top - 6),
      navBottomHit: hitAt(rect.bottom + 6),
      footerHref: footerLink?.getAttribute('href') ?? null,
      hasTopAnchor: Boolean(document.getElementById('top')),
      deskTransition: getComputedStyle(document.querySelector('.desk-item')).transitionProperty,
    };
  })()`);
  check('theme key meets 44px touch target', targetMetrics.keyWidth >= 44 && targetMetrics.keyHeight >= 44, `${targetMetrics.keyWidth}x${targetMetrics.keyHeight}`);
  check('nav links have an expanded hit area', targetMetrics.navTopHit && targetMetrics.navBottomHit, JSON.stringify({ above: targetMetrics.navTopHit, below: targetMetrics.navBottomHit }));
  check('footer has a back-to-top anchor', targetMetrics.footerHref === '#top' && targetMetrics.hasTopAnchor, `${targetMetrics.footerHref} / #top exists=${targetMetrics.hasTopAnchor}`);
  check('desk items transition hover movement', targetMetrics.deskTransition.includes('transform'), targetMetrics.deskTransition);

  // 3c. The CSS-only scroll progress bar should advance to the bottom.
  const progressBefore = await evaluate(`(() => {
    const bar = document.querySelector('.scroll-progress');
    if (!bar || getComputedStyle(bar).display === 'none') return 'unsupported';
    return getComputedStyle(bar).transform;
  })()`);
  let progressAfter = progressBefore;
  if (progressBefore !== 'unsupported') {
    await evaluate('window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })');
    await sleep(400);
    progressAfter = await evaluate('getComputedStyle(document.querySelector(".scroll-progress")).transform');
    await evaluate('window.scrollTo({ top: 0, behavior: "instant" })');
    await sleep(300);
  }
  check('scroll progress bar tracks page scroll', progressBefore === 'unsupported' || progressBefore !== progressAfter, `${progressBefore} -> ${progressAfter}`);

  // 4. Sticky note cycles on click.
  await cdp.send('Emulation.setEmulatedMedia', { features: [] });
  const noteBefore = await evaluate('document.querySelector(".sticky-paper__text")?.textContent');
  await evaluate('document.querySelector(".sticky-paper").click()');
  await sleep(300);
  const noteAfter = await evaluate('document.querySelector(".sticky-paper__text")?.textContent');
  check('sticky note cycles', Boolean(noteBefore) && Boolean(noteAfter) && noteBefore !== noteAfter, `${JSON.stringify(noteBefore)} -> ${JSON.stringify(noteAfter)}`);

  // 5. Reduced motion disables the desk drop-in animation.
  await cdp.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await evaluate('location.reload()');
  await sleep(1000);
  const anim = await evaluate('getComputedStyle(document.querySelector(".desk-item")).animationName');
  check('reduced motion disables card animation', anim === 'none', `animation-name=${anim}`);

  // 6. All internal links in the main nav respond 200.
  for (const href of ['/work/', '/blog/', '/about/']) {
    const res = await fetch(base + href);
    check(`route ${href}`, res.status === 200, `status=${res.status}`);
  }

  await cdp.close();
} catch (error) {
  console.error(error);
  checks.push({ name: 'script', pass: false, detail: error.message });
} finally {
  try { spawn('taskkill', ['/pid', String(browser.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
  const failed = checks.filter((item) => !item.pass);
  console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
