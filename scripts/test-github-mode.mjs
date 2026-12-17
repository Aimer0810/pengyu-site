// End-to-end check of ADMIN_STORE=github against scripts/mock-github-server.mjs.
// Start the mock server and an Astro server with GitHub env vars first; see README.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = (process.env.TEST_BASE || 'http://127.0.0.1:4323').replace(/\/+$/, '');
const mockBase = (process.env.MOCK_GITHUB_URL || 'http://127.0.0.1:4399').replace(/\/+$/, '');

const env = Object.fromEntries(
  (await readFile(path.join(root, '.env'), 'utf8'))
    .split(/\r?\n/)
    .filter((line) => line.includes('=') && !line.trim().startsWith('#'))
    .map((line) => {
      const index = line.indexOf('=');
      return [line.slice(0, index), line.slice(index + 1)];
    }),
);
const username = env.ADMIN_USERNAME || 'admin';
const password = env.ADMIN_PASSWORD || '';

let passed = 0;
let failed = 0;
function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`PASS ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed += 1;
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

let cookie = '';
async function request(pathname, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.cookie !== false && cookie) headers.Cookie = cookie;
  if (options.json !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${base}${pathname}`, {
    method: options.method || (options.json !== undefined ? 'POST' : 'GET'),
    headers,
    body: options.json !== undefined ? JSON.stringify(options.json) : undefined,
    redirect: 'manual',
  });
  return response;
}

async function json(response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { parseError: text.slice(0, 200) };
  }
}

async function api(pathname, options = {}) {
  const response = await request(pathname, options);
  return { status: response.status, data: await json(response), response };
}

async function mockState() {
  const response = await fetch(`${mockBase}/__state`);
  return response.json();
}

async function localSnapshot() {
  const blog = (await readdir(path.join(root, 'src/content/blog'))).sort();
  const work = (await readdir(path.join(root, 'src/content/work'))).sort();
  return {
    blog,
    work,
    site: await readFile(path.join(root, 'src/data/site.json')),
    photo: await readFile(path.join(root, 'src/assets/profile-photo.webp')),
  };
}

const before = await localSnapshot();

// 1. Login and session.
const sessionBefore = await api('/api/admin/session/');
check('session starts logged out', sessionBefore.data?.authenticated === false);
check('session reports github store', sessionBefore.data?.store === 'github', JSON.stringify(sessionBefore.data));

const unauthList = await request('/api/admin/articles/', { cookie: false });
check('articles require login', unauthList.status === 401);

const login = await request('/api/admin/login/', { json: { username, password }, cookie: false });
const setCookie = login.headers.getSetCookie?.() ?? [];
cookie = setCookie.map((value) => value.split(';')[0]).join('; ');
check('login succeeds', login.status === 200, `status ${login.status}`);
check('login sets an HttpOnly cookie', setCookie.some((value) => /HttpOnly/i.test(value)));

const sessionAfter = await api('/api/admin/session/');
check('session is authenticated', sessionAfter.data?.authenticated === true);
check('session username matches', sessionAfter.data?.username === username);

// 2. List and read existing content from GitHub.
const list = await api('/api/admin/articles/');
const slugs = (list.data?.items || []).map((item) => item.slug);
check('list reads 3 seed articles from GitHub', list.status === 200 && slugs.length === 3, slugs.join(', '));
check('list sorted newest first', slugs[0] === 'placeholder-post-1');

const originalProfile = await api('/api/admin/profile/');
check('profile reads from GitHub', originalProfile.status === 200 && originalProfile.data?.profile?.name === '彭雨');

// 3. Article create / read / update / duplicate / delete.
const blogPayload = {
  title: 'GitHub 模式测试文章',
  summary: '这篇只提交到 mock GitHub，不写本地文件。',
  date: '2026-12-20',
  category: '测试',
  tags: ['GitHub', '测试'],
  draft: true,
  featured: false,
  body: '## 来自 GitHub\n\n正文。\n',
};
const createdBlog = await api('/api/admin/articles/', { json: { ...blogPayload, slug: 'gh-mode-test' } });
check('create article', createdBlog.status === 201, `status ${createdBlog.status} ${JSON.stringify(createdBlog.data).slice(0, 120)}`);
let state = await mockState();
const savedBlog = state.files.find((item) => item.path === 'src/content/blog/gh-mode-test.md');
check('article is committed to mock repo', Boolean(savedBlog), savedBlog ? `${savedBlog.size} bytes` : 'missing');
check('article frontmatter has expected fields', Boolean(savedBlog?.text?.includes('title: GitHub 模式测试文章') && savedBlog.text.includes("date: '2026-12-20'")));
check('article frontmatter keeps blank line after frontmatter', Boolean(savedBlog?.text?.includes('---\n\n## 来自 GitHub')));
check('article create commit message', state.commits.some((c) => c.action === 'create' && c.path === 'src/content/blog/gh-mode-test.md' && c.message.includes('新建文章')));

const fetchedBlog = await api('/api/admin/articles/gh-mode-test/');
check('read created article', fetchedBlog.status === 200 && fetchedBlog.data?.item?.data?.title === 'GitHub 模式测试文章' && fetchedBlog.data?.item?.body === blogPayload.body);

const duplicate = await api('/api/admin/articles/', { json: { ...blogPayload, slug: 'gh-mode-test' } });
check('duplicate slug is rejected', duplicate.status === 409, `status ${duplicate.status}`);

const invalidBlog = await api('/api/admin/articles/', { json: { ...blogPayload, slug: 'gh-mode-test-2', title: '' } });
check('validation rejects empty title', invalidBlog.status === 400);

const updatedBlog = await api('/api/admin/articles/gh-mode-test/', {
  method: 'PUT',
  json: { ...blogPayload, title: 'GitHub 模式测试文章（已更新）', updated: '2026-12-21', tags: ['GitHub', '更新'], body: '## 来自 GitHub\n\n更新后的正文。\n' },
});
check('update article', updatedBlog.status === 200, `status ${updatedBlog.status} ${JSON.stringify(updatedBlog.data).slice(0, 120)}`);
const fetchedUpdated = await api('/api/admin/articles/gh-mode-test/');
check('updated article fields persist', fetchedUpdated.data?.item?.data?.title === 'GitHub 模式测试文章（已更新）' && fetchedUpdated.data?.item?.data?.updated === '2026-12-21' && fetchedUpdated.data?.item?.data?.tags?.join(',') === 'GitHub,更新');
state = await mockState();
check('article update commit recorded', state.commits.some((c) => c.action === 'update' && c.path === 'src/content/blog/gh-mode-test.md'));

// 4. Origin check and good/bad image paths.
const evilOrigin = await api('/api/admin/articles/gh-mode-test/', {
  method: 'PUT',
  headers: { Origin: 'https://evil.example' },
  json: { ...blogPayload, title: 'x' },
});
check('cross-origin write is rejected', evilOrigin.status === 403);

// 5. Image upload through GitHub store.
const png = await sharp({ create: { width: 480, height: 270, channels: 3, background: { r: 200, g: 40, b: 40 } } }).jpeg().toBuffer();
const uploaded = await api('/api/admin/upload/', {
  json: { kind: 'work', slug: 'gh-mode-test-work', dataUrl: `data:image/jpeg;base64,${png.toString('base64')}` },
});
const uploadPath = uploaded.data?.path;
const uploadMediaPath = uploaded.data?.mediaPath;
check('upload image to GitHub', uploaded.status === 200 && /^\.\/_images\/gh-mode-test-work-.*\.webp$/.test(uploadPath || ''), uploadPath || JSON.stringify(uploaded.data));
state = await mockState();
check('uploaded image exists in mock repo', Boolean(state.files.find((item) => item.path === uploadMediaPath)), uploadMediaPath);
check('image upload commit recorded', state.commits.some((c) => c.action === 'create' && c.path === uploadMediaPath && c.message.includes('上传图片')));

const mediaResponse = await request(`/api/admin/media/?path=${encodeURIComponent(uploadMediaPath)}`);
const mediaBuffer = Buffer.from(await mediaResponse.arrayBuffer());
check('media endpoint serves image from GitHub', mediaResponse.status === 200 && mediaResponse.headers.get('content-type') === 'image/webp' && mediaBuffer.subarray(0, 4).toString('ascii') === 'RIFF', `${mediaResponse.status} ${mediaBuffer.length} bytes`);

const missingCoverWork = await api('/api/admin/works/', {
  json: {
    slug: 'gh-mode-test-work', title: 'GitHub 模式测试作品', summary: '摘要', date: '2026-12-20', tags: [], cover: './_images/not-there.webp',
    coverAlt: '不存在的图', status: '测试中', role: '测试', background: '背景', outcome: '成果', featured: false, gallery: [], body: '',
  },
});
check('work with missing cover is rejected', missingCoverWork.status === 422, `status ${missingCoverWork.status}`);

// 6. Work create / read / delete with a real uploaded cover.
const workPayload = {
  title: 'GitHub 模式测试作品',
  summary: '验证作品和图片。',
  date: '2026-12-20',
  tags: ['测试', '图片'],
  cover: uploadPath,
  coverAlt: '红色测试封面',
  status: '测试中',
  role: '测试',
  background: '测试背景',
  outcome: '测试结果',
  link: 'https://example.com/demo',
  featured: false,
  gallery: [{ src: uploadPath, alt: '红色测试截图' }],
  body: '## 测试\n\n正文。\n',
};
const createdWork = await api('/api/admin/works/', { json: { ...workPayload, slug: 'gh-mode-test-work' } });
check('create work', createdWork.status === 201, `status ${createdWork.status} ${JSON.stringify(createdWork.data).slice(0, 120)}`);
const fetchedWork = await api('/api/admin/works/gh-mode-test-work/');
check('read created work', fetchedWork.status === 200 && fetchedWork.data?.item?.data?.cover === uploadPath && fetchedWork.data?.item?.data?.gallery?.[0]?.alt === '红色测试截图');
state = await mockState();
const savedWork = state.files.find((item) => item.path === 'src/content/work/gh-mode-test-work.md');
check('work is committed to mock repo', Boolean(savedWork) && savedWork.text.includes('cover: ./_images/'));

// 7. Profile save and restore.
const profile = originalProfile.data.profile;
const changedProfile = { ...profile, aboutLead: `${profile.aboutLead}（GitHub 模式测试）` };
const saveChanged = await api('/api/admin/profile/', { method: 'PUT', json: changedProfile });
check('save profile to GitHub', saveChanged.status === 200, `status ${saveChanged.status} ${JSON.stringify(saveChanged.data).slice(0, 120)}`);
const profileAfterChange = await api('/api/admin/profile/');
check('profile change persists', profileAfterChange.data?.profile?.aboutLead === changedProfile.aboutLead);
state = await mockState();
check('profile commit recorded', state.commits.some((c) => c.path === 'src/data/site.json' && c.message.includes('更新个人资料')));

const saveRestored = await api('/api/admin/profile/', { method: 'PUT', json: profile });
check('restore profile', saveRestored.status === 200 && JSON.stringify((await api('/api/admin/profile/')).data.profile) === JSON.stringify(profile));

// 8. Profile photo upload.
const jpg = await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 255, g: 214, b: 10 } } }).jpeg().toBuffer();
const photoUpload = await api('/api/admin/upload/', { json: { kind: 'profile', dataUrl: `data:image/jpeg;base64,${jpg.toString('base64')}` } });
check('upload profile photo', photoUpload.status === 200);
const photoMedia = await request('/api/admin/media/?path=src%2Fassets%2Fprofile-photo.webp');
const photoBuffer = Buffer.from(await photoMedia.arrayBuffer());
const photoMeta = await sharp(photoBuffer).metadata();
check('profile photo served and square 900x900', photoMedia.status === 200 && photoMeta.format === 'webp' && photoMeta.width === 900 && photoMeta.height === 900, `${photoMeta.format} ${photoMeta.width}x${photoMeta.height}`);
state = await mockState();
check('profile photo commit recorded', state.commits.some((c) => c.path === 'src/assets/profile-photo.webp' && c.message.includes('上传图片')));

// 9. Delete work and article.
const deleteWork = await api('/api/admin/works/gh-mode-test-work/', { method: 'DELETE' });
check('delete work', deleteWork.status === 200, `status ${deleteWork.status}`);
check('deleted work returns 404', (await api('/api/admin/works/gh-mode-test-work/')).status === 404);
state = await mockState();
check('work delete removed the file', !state.files.find((item) => item.path === 'src/content/work/gh-mode-test-work.md'));

const deleteBlog = await api('/api/admin/articles/gh-mode-test/', { method: 'DELETE' });
check('delete article', deleteBlog.status === 200, `status ${deleteBlog.status}`);
check('deleted article returns 404', (await api('/api/admin/articles/gh-mode-test/')).status === 404);
const listAfter = await api('/api/admin/articles/');
check('list no longer contains deleted article', !(listAfter.data?.items || []).some((item) => item.slug === 'gh-mode-test'));

// 10. Logout.
const logout = await request('/api/admin/logout/', { method: 'POST' });
const clearedCookies = logout.headers.getSetCookie?.() ?? [];
check('logout succeeds', logout.status === 200);
check(
  'logout expires the cookie',
  // Astro's cookies.delete() writes an already-expired cookie, which browsers drop.
  clearedCookies.some((value) => /^admin_session=/.test(value) && /Expires=Thu, 01 Jan 1970/i.test(value)),
  clearedCookies.join(' | ').slice(0, 140),
);
// A browser drops the cookie here; the token itself is stateless and expires on its own.
cookie = '';
const sessionOut = await api('/api/admin/session/');
check('session is logged out', sessionOut.data?.authenticated === false);
check('articles require login again', (await request('/api/admin/articles/')).status === 401);

// 11. Local files must be untouched by GitHub mode.
const after = await localSnapshot();
check('local blog files unchanged', JSON.stringify(after.blog) === JSON.stringify(before.blog));
check('local work files unchanged', JSON.stringify(after.work) === JSON.stringify(before.work));
check('local site.json unchanged', after.site.equals(before.site));
check('local profile photo unchanged', after.photo.equals(before.photo));

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
