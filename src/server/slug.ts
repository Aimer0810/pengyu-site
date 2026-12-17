import crypto from 'node:crypto';
import { pinyin } from 'pinyin-pro';
import type { ContentKind } from './content';
import type { ContentStore } from './storeTypes';

const MAX_LENGTH = 60;

/** Turn a title into a URL-safe slug, pinyin for Chinese and kebab-case for English. */
export function slugifyTitle(title: string): string {
  const text = title.trim();
  if (!text) return '';
  const raw = pinyin(text, { toneType: 'none', nonZh: 'consecutive' })
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return raw.slice(0, MAX_LENGTH).replace(/-+$/g, '');
}

/** Generate a slug from the title, appending -2, -3… if the repo already uses it. */
export async function generateUniqueSlug(store: ContentStore, kind: ContentKind, title: string): Promise<string> {
  const fallback = `${kind === 'blog' ? 'post' : 'work'}-${new Date().toISOString().slice(0, 10)}`;
  const base = slugifyTitle(title) || fallback;
  let candidate = base;
  for (let index = 2; index <= 200; index += 1) {
    if (!(await store.get(kind, candidate))) return candidate;
    candidate = `${base}-${index}`;
  }
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}
