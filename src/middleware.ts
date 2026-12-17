import { defineMiddleware } from 'astro:middleware';
import { ADMIN_COOKIE, verifySessionToken } from './server/auth';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const PUBLIC_API = new Set(['/api/admin/login', '/api/admin/session', '/api/admin/logout']);

function jsonError(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  const isAdminPage = pathname === '/admin' || pathname.startsWith('/admin/');
  const isAdminApi = pathname === '/api/admin' || pathname.startsWith('/api/admin/');

  if (isAdminApi) {
    if (!SAFE_METHODS.has(context.request.method)) {
      const origin = context.request.headers.get('origin');
      // Same-origin admin requests should match; allow non-browser clients without Origin.
      if (origin && origin !== context.url.origin) {
        return jsonError(403, '请求来源不被允许');
      }
    }

    const normalized = pathname.replace(/\/+$/, '');
    if (!PUBLIC_API.has(normalized)) {
      const session = verifySessionToken(context.cookies.get(ADMIN_COOKIE)?.value);
      if (!session) return jsonError(401, '未登录或登录已过期');
      context.locals.admin = session;
    }
  }

  const response = await next();
  if (isAdminPage || isAdminApi) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('Cache-Control', 'no-store');
  }
  return response;
});
