import crypto from 'node:crypto';
import path from 'node:path';
import type { APIContext, APIRoute } from 'astro';
import {
  ADMIN_COOKIE,
  SESSION_TTL_SECONDS,
  canAttemptLogin,
  clearLoginFailures,
  createSessionToken,
  credentialsMatch,
  loginBlockedFor,
  recordLoginFailure,
  verifySessionToken,
} from '../../../server/auth';
import {
  ContentInputError,
  assertSlug,
  parseBlogInput,
  parseWorkInput,
  type BlogRecord,
  type ContentKind,
  type GalleryImage,
  type WorkRecord,
} from '../../../server/content';
import { getAdminConfig } from '../../../server/env';
import { decodeImageDataUrl, prepareContentImage, prepareProfileImage, ImageInputError } from '../../../server/images';
import { ProfileInputError, parseProfileInput } from '../../../server/profile';
import { generateUniqueSlug } from '../../../server/slug';
import { StoreError, getStore } from '../../../server/store';

export const prerender = false;

class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function readJson(request: Request, maxBytes: number): Promise<Record<string, unknown>> {
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > maxBytes) throw new ApiError(413, '请求数据过大');
  const text = await request.text();
  if (text.length > maxBytes) throw new ApiError(413, '请求数据过大');
  if (!text.trim()) return {};
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('not an object');
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw new ApiError(400, '请求数据格式不正确');
  }
}

function contentDir(kind: ContentKind): string {
  return path.posix.join('src', 'content', kind);
}

function imageRepoPath(kind: ContentKind, relative: string): string {
  return path.posix.join(contentDir(kind), relative.replace(/^\.\//, ''));
}

async function ensureImagesExist(store: ReturnType<typeof getStore>, kind: ContentKind, data: { cover?: string; gallery?: GalleryImage[] }): Promise<void> {
  const paths = [data.cover, ...(data.gallery ?? []).map((item) => item.src)].filter(Boolean) as string[];
  for (const relative of paths) {
    if (!(await store.exists(imageRepoPath(kind, relative)))) {
      throw new ApiError(422, `图片不存在：${relative}。请重新上传后再保存`);
    }
  }
}

function clientKey(context: APIContext): string {
  try {
    if (context.clientAddress) return context.clientAddress;
  } catch {
    // Dev servers may not provide a client address.
  }
  const forwarded = context.request.headers.get('x-forwarded-for');
  return forwarded?.split(',')[0]?.trim() || 'local';
}

function cookieOptions(context: APIContext) {
  const config = getAdminConfig();
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure: config.cookieSecure || context.url.protocol === 'https:',
    maxAge: SESSION_TTL_SECONDS,
  };
}

function getMediaType(filePath: string): string | null {
  const ext = path.extname(filePath).toLowerCase();
  return (
    {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.avif': 'image/avif',
    }[ext] ?? null
  );
}

function allowedMediaPath(repoPath: string): boolean {
  if (repoPath === 'src/assets/profile-photo.webp') return true;
  if (!/^src\/content\/(?:blog|work)\/_images\/[A-Za-z0-9._-]+$/.test(repoPath)) return false;
  return getMediaType(repoPath) !== null;
}

async function handleLogin(context: APIContext): Promise<Response> {
  if (context.request.method !== 'POST') return json({ error: '不支持的请求方法' }, 405);
  const config = getAdminConfig();
  if (!config.password || !config.sessionSecret) {
    return json({ error: '后台账号还没有配置：请设置 ADMIN_PASSWORD 和 ADMIN_SESSION_SECRET' }, 503);
  }
  const key = clientKey(context);
  if (!canAttemptLogin(key)) {
    const wait = Math.ceil(loginBlockedFor(key) / 60000);
    return json({ error: `尝试次数太多，请 ${wait || 1} 分钟后再试` }, 429);
  }
  const body = await readJson(context.request, 4096);
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!credentialsMatch(username, password)) {
    recordLoginFailure(key);
    return json({ error: '用户名或密码不正确' }, 401);
  }
  clearLoginFailures(key);
  context.cookies.set(ADMIN_COOKIE, createSessionToken(config.username), cookieOptions(context));
  return json({ ok: true });
}

function handleSession(context: APIContext): Response {
  if (context.request.method !== 'GET') return json({ error: '不支持的请求方法' }, 405);
  const config = getAdminConfig();
  const session = verifySessionToken(context.cookies.get(ADMIN_COOKIE)?.value);
  return json({
    authenticated: Boolean(session),
    username: session?.username ?? null,
    store: config.store,
    configured: Boolean(config.password && config.sessionSecret),
  });
}

function handleLogout(context: APIContext): Response {
  if (context.request.method !== 'POST') return json({ error: '不支持的请求方法' }, 405);
  context.cookies.delete(ADMIN_COOKIE, { path: '/' });
  return json({ ok: true });
}

async function handleProfile(context: APIContext): Promise<Response> {
  const store = getStore();
  if (context.request.method === 'GET') {
    if (new URL(context.request.url).searchParams.get('refresh') === '1') store.invalidate();
    return json({ profile: await store.getProfile() });
  }
  if (context.request.method !== 'PUT') return json({ error: '不支持的请求方法' }, 405);
  const input = await readJson(context.request, 1_000_000);
  const profile = parseProfileInput(input);
  await store.saveProfile(profile);
  return json({ profile });
}

async function handleContentList(context: APIContext, kind: ContentKind, method: string): Promise<Response> {
  const store = getStore();
  if (method === 'GET') {
    if (new URL(context.request.url).searchParams.get('refresh') === '1') store.invalidate();
    return json({ items: await store.list(kind) });
  }
  if (method !== 'POST') return json({ error: '不支持的请求方法' }, 405);

  const body = await readJson(context.request, 1_000_000);
  const rawSlug = typeof body.slug === 'string' ? body.slug.trim() : '';
  const slug = rawSlug
    ? assertSlug(rawSlug)
    : await generateUniqueSlug(store, kind, typeof body.title === 'string' ? body.title : '');
  if (kind === 'blog') {
    const parsed = parseBlogInput(body);
    const { body: content, ...data } = parsed;
    const record: BlogRecord = { slug, data, body: content };
    await ensureImagesExist(store, kind, data);
    await store.create(kind, record);
    return json({ item: record }, 201);
  }
  const parsed = parseWorkInput(body);
  const { body: content, ...data } = parsed;
  const record: WorkRecord = { slug, data, body: content };
  await ensureImagesExist(store, kind, data);
  await store.create(kind, record);
  return json({ item: record }, 201);
}

async function handleContentItem(context: APIContext, kind: ContentKind, slugValue: string, method: string): Promise<Response> {
  const slug = assertSlug(slugValue);
  const store = getStore();
  if (method === 'GET') {
    const record = await store.get(kind, slug);
    if (!record) throw new ApiError(404, '内容不存在');
    return json({ item: record });
  }
  if (method === 'DELETE') {
    await store.remove(kind, slug);
    return json({ ok: true });
  }
  if (method !== 'PUT') return json({ error: '不支持的请求方法' }, 405);

  const body = await readJson(context.request, 1_000_000);
  if (kind === 'blog') {
    const parsed = parseBlogInput(body);
    const { body: content, ...data } = parsed;
    const record: BlogRecord = { slug, data, body: content };
    await ensureImagesExist(store, kind, data);
    await store.update(kind, slug, record);
    return json({ item: record });
  }
  const parsed = parseWorkInput(body);
  const { body: content, ...data } = parsed;
  const record: WorkRecord = { slug, data, body: content };
  await ensureImagesExist(store, kind, data);
  await store.update(kind, slug, record);
  return json({ item: record });
}

async function handleUpload(context: APIContext): Promise<Response> {
  if (context.request.method !== 'POST') return json({ error: '不支持的请求方法' }, 405);
  const body = await readJson(context.request, 20 * 1024 * 1024);
  const kind = body.kind;
  if (kind !== 'blog' && kind !== 'work' && kind !== 'profile') {
    throw new ApiError(400, '上传类型不正确');
  }
  const buffer = decodeImageDataUrl(body.dataUrl);
  const store = getStore();

  if (kind === 'profile') {
    const output = await prepareProfileImage(buffer);
    await store.writeBinary('src/assets/profile-photo.webp', output);
    return json({ profile: true, path: 'src/assets/profile-photo.webp', version: Date.now() });
  }

  const rawSlug = typeof body.slug === 'string' ? body.slug.trim() : '';
  const slug = rawSlug ? assertSlug(rawSlug) : 'draft';
  const output = await prepareContentImage(buffer);
  const filename = `${slug}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}.webp`;
  const repoPath = `src/content/${kind}/_images/${filename}`;
  await store.writeBinary(repoPath, output);
  return json({
    path: `./_images/${filename}`,
    mediaPath: repoPath,
    version: Date.now(),
  });
}

async function handleMedia(context: APIContext): Promise<Response> {
  if (context.request.method !== 'GET') return json({ error: '不支持的请求方法' }, 405);
  const url = new URL(context.request.url);
  const repoPath = url.searchParams.get('path') ?? '';
  if (!allowedMediaPath(repoPath)) throw new ApiError(400, '图片路径不允许');
  const data = await getStore().readBinary(repoPath);
  if (!data) throw new ApiError(404, '图片不存在');
  const type = getMediaType(repoPath);
  if (!type) throw new ApiError(400, '图片路径不允许');
  return new Response(new Uint8Array(data), {
    headers: {
      'Content-Type': type,
      'Content-Length': String(data.length),
      'Cache-Control': 'private, max-age=60',
    },
  });
}

export const ALL: APIRoute = async (context) => {
  const segments = String(context.params.path ?? '').split('/').filter(Boolean).map((part) => decodeURIComponent(part));
  const method = context.request.method.toUpperCase();
  const head = segments[0] ?? '';

  try {
    if (head === 'login') return await handleLogin(context);
    if (head === 'session') return handleSession(context);
    if (head === 'logout') return handleLogout(context);
    if (head === 'profile') return await handleProfile(context);
    if (head === 'upload') return await handleUpload(context);
    if (head === 'media') return await handleMedia(context);
    if (head === 'articles' || head === 'works') {
      const kind: ContentKind = head === 'articles' ? 'blog' : 'work';
      if (segments.length === 1) return await handleContentList(context, kind, method);
      if (segments.length === 2) return await handleContentItem(context, kind, segments[1], method);
    }
    return json({ error: '接口不存在' }, 404);
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.message }, error.status);
    if (error instanceof ContentInputError || error instanceof ProfileInputError || error instanceof ImageInputError) {
      return json({ error: error.message }, 400);
    }
    if (error instanceof StoreError) {
      return json({ error: error.message }, error.message.includes('已存在') ? 409 : 400);
    }
    console.error('[admin api]', error);
    return json({ error: '服务器内部错误' }, 500);
  }
};
