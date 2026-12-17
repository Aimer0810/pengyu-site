import crypto from 'node:crypto';
import { getAdminConfig } from './env';

export const ADMIN_COOKIE = 'admin_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const MAX_LOGIN_FAILURES = 8;

const loginAttempts = new Map<string, { count: number; firstAt: number; blockedUntil: number }>();

export interface AdminSession {
  username: string;
  expiresAt: number;
}

function hmac(value: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(value).digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function credentialsMatch(username: string, password: string): boolean {
  const config = getAdminConfig();
  if (!config.password || !config.sessionSecret) return false;
  // Compare digests so both checks take the same time regardless of input length.
  return safeEqual(username, config.username) && safeEqual(password, config.password);
}

export function createSessionToken(username: string, now = Date.now()): string {
  const config = getAdminConfig();
  const payload = Buffer.from(
    JSON.stringify({ u: username, e: now + SESSION_TTL_SECONDS * 1000 }),
    'utf8',
  ).toString('base64url');
  return `${payload}.${hmac(payload, config.sessionSecret)}`;
}

export function verifySessionToken(token: string | undefined | null): AdminSession | null {
  if (!token) return null;
  const config = getAdminConfig();
  if (!config.sessionSecret || !token.includes('.')) return null;

  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  if (!safeEqual(signature, hmac(payload, config.sessionSecret))) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      u?: unknown;
      e?: unknown;
    };
    if (typeof data.u !== 'string' || typeof data.e !== 'number') return null;
    if (data.u !== config.username || data.e <= Date.now()) return null;
    return { username: data.u, expiresAt: data.e };
  } catch {
    return null;
  }
}

export function canAttemptLogin(key: string): boolean {
  const entry = loginAttempts.get(key);
  if (!entry) return true;
  const now = Date.now();
  if (entry.blockedUntil > now) return false;
  if (now - entry.firstAt > LOGIN_WINDOW_MS) {
    loginAttempts.delete(key);
    return true;
  }
  return entry.count < MAX_LOGIN_FAILURES;
}

export function loginBlockedFor(key: string): number {
  const entry = loginAttempts.get(key);
  return entry ? Math.max(0, entry.blockedUntil - Date.now()) : 0;
}

export function recordLoginFailure(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now - entry.firstAt > LOGIN_WINDOW_MS) {
    loginAttempts.set(key, { count: 1, firstAt: now, blockedUntil: 0 });
    return;
  }
  entry.count += 1;
  if (entry.count >= MAX_LOGIN_FAILURES) {
    entry.blockedUntil = now + LOGIN_WINDOW_MS;
  }
}

export function clearLoginFailures(key: string): void {
  loginAttempts.delete(key);
}
