import type { ContentKind, ProfileData, SessionInfo, UploadResult } from './types';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body } = options;
  let response: Response;
  try {
    response = await fetch(`/api/admin/${path}`, {
      method,
      credentials: 'same-origin',
      // Send JSON content-type on every write, including bodyless DELETE; Astro
      // treats DELETE without one as a form submission and applies a stricter
      // cross-origin check that fails behind Altare's TLS proxy.
      headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('网络请求失败，请检查后台服务是否在运行', 0);
  }

  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Non-JSON responses (for example an unexpected dev-server error page).
  }

  if (!response.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `请求失败（${response.status}）`;
    throw new ApiError(message, response.status);
  }
  return data as T;
}

export function getSession(): Promise<SessionInfo> {
  return api<SessionInfo>('session/');
}

export function contentPath(kind: ContentKind, value: string): string {
  return `src/content/${kind}/${value.replace(/^\.\//, '')}`;
}

export function mediaUrl(repoPath: string, version = 0): string {
  return `/api/admin/media/?path=${encodeURIComponent(repoPath)}&v=${version}`;
}

export function contentMediaUrl(kind: ContentKind, value: string, version = 0): string {
  return mediaUrl(contentPath(kind, value), version);
}

export function uploadImage(
  kind: 'blog' | 'work' | 'profile',
  slug: string,
  dataUrl: string,
): Promise<UploadResult> {
  return api<UploadResult>('upload/', { method: 'POST', body: { kind, slug, dataUrl } });
}

export function saveProfile(profile: ProfileData): Promise<{ profile: ProfileData }> {
  return api<{ profile: ProfileData }>('profile/', { method: 'PUT', body: profile });
}
