import { defineMiddleware } from 'astro:middleware';
import type { APIContext } from 'astro';
import { ADMIN_COOKIE, verifySessionToken } from './server/auth';
import { readEnv } from './server/env';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const PUBLIC_API = new Set(['/api/admin/login', '/api/admin/session', '/api/admin/logout']);

/**
 * Behind a TLS-terminating proxy (Altare), Astro may see the request as http
 * while the browser Origin is https. Match on host instead of exact origin.
 */
function isAllowedOrigin(origin: string, context: APIContext): boolean {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  const forwardedHost = context.request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  let siteHost = '';
  try {
    siteHost = new URL(readEnv('SITE_URL')).host;
  } catch {
    // SITE_URL is optional; ignore when unset/malformed.
  }
  const hosts = [context.url.host, context.request.headers.get('host'), forwardedHost, siteHost]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.toLowerCase());
  return hosts.includes(parsed.host.toLowerCase());
}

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
      // Same-host admin requests pass; non-browser clients may omit Origin.
      if (origin && !isAllowedOrigin(origin, context)) {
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
