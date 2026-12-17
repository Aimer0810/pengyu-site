import { getImage } from 'astro:assets';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ImageMetadata } from 'astro';

const PHOTO_FILE = fileURLToPath(new URL('../assets/profile-photo.webp', import.meta.url));

/**
 * mtime of the profile photo. The admin replaces this file in place, so the
 * timestamp is what tells a fresh upload apart from a cached response.
 */
export function photoVersion(): number {
  try {
    return Math.round(statSync(PHOTO_FILE).mtimeMs);
  } catch {
    return 0;
  }
}

/**
 * Dev-only cache buster. In dev Astro serves /_image/ with a one-year
 * Cache-Control and no content hash in the URL, so a replaced photo would keep
 * showing the old bytes. Production builds get hashed filenames instead.
 */
export function versionedPhotoUrl(url: string): string {
  if (!import.meta.env.DEV) return url;
  return `${url}${url.includes('?') ? '&' : '?'}v=${photoVersion()}`;
}

/** Dev-only optimized photo with a versioned URL; production keeps using <Image>. */
export async function getDevPhoto(src: ImageMetadata, width: number): Promise<string> {
  const img = await getImage({ src, width, height: width, format: 'webp', quality: 82 });
  return versionedPhotoUrl(img.src);
}
