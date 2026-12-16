// Build subset WOFF2 fonts from the characters actually used on the site.
//
// Usage: npm run fonts
//
// Source fonts are downloaded once from Google Fonts (via jsDelivr) into
// scripts/.fonts (gitignored) and cached there. After adding a lot of new
// Chinese content, rerun this command so new characters keep the intended
// typeface; otherwise they fall back to the system Chinese font.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cacheDir = path.join(root, 'scripts', '.fonts');
const outDir = path.join(root, 'src', 'assets', 'fonts');
const licenseDir = path.join(outDir, 'licenses');

const sourceFiles = {
  noto: {
    file: 'NotoSansSC-VF.ttf',
    url: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf',
    license: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/notosanssc/OFL.txt',
    licenseFile: 'NotoSansSC-OFL.txt',
  },
  hand: {
    file: 'MaShanZheng-Regular.ttf',
    url: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/mashanzheng/MaShanZheng-Regular.ttf',
    license: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/mashanzheng/OFL.txt',
    licenseFile: 'MaShanZheng-OFL.txt',
  },
  mono: {
    file: 'JetBrainsMono-VF.ttf',
    url: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/jetbrainsmono/JetBrainsMono%5Bwght%5D.ttf',
    license: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/jetbrainsmono/OFL.txt',
    licenseFile: 'JetBrainsMono-OFL.txt',
  },
};

const SOURCE_EXTENSIONS = new Set(['.astro', '.ts', '.tsx', '.js', '.mjs', '.md', '.mdx', '.css', '.json']);
const BASE_TEXT = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~';
const CJK_PUNCTUATION = '，。、；：？！“”‘’（）《》【】〔〕—…·「」『』～→←↗↘↻';

async function download(url, destination, timeoutMs = 120000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    await writeFile(destination, buffer);
    return buffer;
  } finally {
    clearTimeout(timer);
  }
}

async function ensureSource(key) {
  const source = sourceFiles[key];
  const target = path.join(cacheDir, source.file);
  try {
    const existing = await readFile(target);
    if (existing.length > 10_000) return existing;
  } catch {
    // Not cached yet.
  }
  console.log(`downloading ${source.file}...`);
  const buffer = await download(source.url, target);
  console.log(`cached ${source.file} (${(buffer.length / 1024 / 1024).toFixed(1)} MB)`);
  return buffer;
}

async function ensureLicense(key) {
  const source = sourceFiles[key];
  const target = path.join(licenseDir, source.licenseFile);
  try {
    return await readFile(target);
  } catch {
    await mkdir(licenseDir, { recursive: true });
    console.log(`downloading ${source.licenseFile}...`);
    await download(source.license, target, 30000);
    return readFile(target);
  }
}

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full)));
    else if (entry.isFile() && SOURCE_EXTENSIONS.has(path.extname(entry.name))) files.push(full);
  }
  return files;
}

function uniqueCharacters(text) {
  return [...new Set([...text])]
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0;
      return code >= 0x20 && code !== 0x7f && !(code >= 0x200b && code <= 0x200f) && code !== 0xfeff;
    })
    .join('');
}

async function main() {
  await mkdir(cacheDir, { recursive: true });
  await mkdir(outDir, { recursive: true });

  for (const key of Object.keys(sourceFiles)) await ensureLicense(key);

  const files = await walk(path.join(root, 'src'));
  let allText = '';
  for (const file of files) {
    allText += (await readFile(file, 'utf8')) + '\n';
  }
  const siteSource = await readFile(path.join(root, 'src', 'data', 'site.ts'), 'utf8');
  const stickySource = await readFile(path.join(root, 'src', 'components', 'StickyNote.tsx'), 'utf8');
  const polaroidSource = await readFile(path.join(root, 'src', 'components', 'Polaroid.astro'), 'utf8');

  const notoText = uniqueCharacters(BASE_TEXT + CJK_PUNCTUATION + allText);
  const handText = uniqueCharacters(BASE_TEXT + CJK_PUNCTUATION + siteSource + stickySource + polaroidSource);
  const monoText = uniqueCharacters(BASE_TEXT + '·—…→←↗↘↻×' + allText);

  console.log(`characters: noto=${[...notoText].length}, hand=${[...handText].length}, mono=${[...monoText].length}`);

  const noto = await ensureSource('noto');
  const notoSubset = await subsetFont(noto, notoText, { targetFormat: 'woff2' });
  await writeFile(path.join(outDir, 'noto-sans-sc.woff2'), notoSubset);
  console.log(`noto-sans-sc.woff2 ${(notoSubset.length / 1024).toFixed(0)} KB`);

  const hand = await ensureSource('hand');
  const handSubset = await subsetFont(hand, handText, { targetFormat: 'woff2' });
  await writeFile(path.join(outDir, 'ma-shan-zheng.woff2'), handSubset);
  console.log(`ma-shan-zheng.woff2 ${(handSubset.length / 1024).toFixed(0)} KB`);

  const mono = await ensureSource('mono');
  const monoSubset = await subsetFont(mono, monoText, { targetFormat: 'woff2' });
  await writeFile(path.join(outDir, 'jetbrains-mono.woff2'), monoSubset);
  console.log(`jetbrains-mono.woff2 ${(monoSubset.length / 1024).toFixed(0)} KB`);

  const css = `/* Generated by scripts/subset-fonts.mjs — do not edit by hand. */
/* Licenses: src/assets/fonts/licenses/ */

@font-face {
  font-family: "Noto Sans SC";
  src: url("../assets/fonts/noto-sans-sc.woff2") format("woff2");
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}

@font-face {
  font-family: "Ma Shan Zheng";
  src: url("../assets/fonts/ma-shan-zheng.woff2") format("woff2");
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}

@font-face {
  font-family: "JetBrains Mono";
  src: url("../assets/fonts/jetbrains-mono.woff2") format("woff2");
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}
`;
  await writeFile(path.join(root, 'src', 'styles', 'fonts.css'), css);
  console.log('wrote src/styles/fonts.css');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
