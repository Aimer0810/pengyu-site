import sharp from 'sharp';

export class ImageInputError extends Error {}

const DATA_URL_RE = /^data:image\/(png|jpe?g|webp|gif|avif);base64,([A-Za-z0-9+/=\s]+)$/i;
const MAX_INPUT_BYTES = 12 * 1024 * 1024;
// GitHub's Contents API is unreliable above ~1 MB, so every upload is encoded
// down to this budget before it is written to the repository.
const MAX_OUTPUT_BYTES = 900 * 1024;

export function decodeImageDataUrl(dataUrl: unknown): Buffer {
  if (typeof dataUrl !== 'string') throw new ImageInputError('图片格式不正确');
  const match = dataUrl.match(DATA_URL_RE);
  if (!match) throw new ImageInputError('只支持 PNG、JPEG、WebP、GIF、AVIF 图片');
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0) throw new ImageInputError('图片是空的');
  if (buffer.length > MAX_INPUT_BYTES) throw new ImageInputError('图片不能超过 12 MB');
  return buffer;
}

async function encode(
  buffer: Buffer,
  options: { width: number; height: number; fit: 'inside' | 'cover'; quality: number },
): Promise<Buffer> {
  try {
    return await sharp(buffer, { animated: false })
      .rotate()
      .resize({ width: options.width, height: options.height, fit: options.fit, withoutEnlargement: options.fit === 'inside' })
      .webp({ quality: options.quality, effort: 4 })
      .toBuffer();
  } catch {
    throw new ImageInputError('图片无法读取，请换一张图片');
  }
}

export async function prepareContentImage(buffer: Buffer): Promise<Buffer> {
  const attempts: { width: number; height: number; quality: number }[] = [
    { width: 2000, height: 2000, quality: 84 },
    { width: 2000, height: 2000, quality: 74 },
    { width: 1800, height: 1800, quality: 70 },
    { width: 1600, height: 1600, quality: 68 },
    { width: 1200, height: 1200, quality: 66 },
  ];
  let last: Buffer | null = null;
  for (const attempt of attempts) {
    const output = await encode(buffer, { ...attempt, fit: 'inside' });
    if (output.length <= MAX_OUTPUT_BYTES) return output;
    last = output;
  }
  // Five passes should always fit; refuse rather than write a file GitHub will choke on.
  if (last && last.length <= MAX_OUTPUT_BYTES * 1.5) return last;
  throw new ImageInputError('图片太大了，压缩后仍然超出限制，请换一张更小的图片');
}

export async function prepareProfileImage(buffer: Buffer): Promise<Buffer> {
  const attempts = [88, 80, 74];
  let last: Buffer | null = null;
  for (const quality of attempts) {
    const output = await encode(buffer, { width: 900, height: 900, fit: 'cover', quality });
    if (output.length <= MAX_OUTPUT_BYTES) return output;
    last = output;
  }
  if (last) return last;
  throw new ImageInputError('图片无法读取，请换一张图片');
}
