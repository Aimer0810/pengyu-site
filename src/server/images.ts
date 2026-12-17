import sharp from 'sharp';

export class ImageInputError extends Error {}

const DATA_URL_RE = /^data:image\/(png|jpe?g|webp|gif|avif);base64,([A-Za-z0-9+/=\s]+)$/i;
const MAX_INPUT_BYTES = 12 * 1024 * 1024;

export function decodeImageDataUrl(dataUrl: unknown): Buffer {
  if (typeof dataUrl !== 'string') throw new ImageInputError('图片格式不正确');
  const match = dataUrl.match(DATA_URL_RE);
  if (!match) throw new ImageInputError('只支持 PNG、JPEG、WebP、GIF、AVIF 图片');
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0) throw new ImageInputError('图片是空的');
  if (buffer.length > MAX_INPUT_BYTES) throw new ImageInputError('图片不能超过 12 MB');
  return buffer;
}

export async function prepareContentImage(buffer: Buffer): Promise<Buffer> {
  try {
    return await sharp(buffer, { animated: false })
      .rotate()
      .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84, effort: 4 })
      .toBuffer();
  } catch {
    throw new ImageInputError('图片无法读取，请换一张图片');
  }
}

export async function prepareProfileImage(buffer: Buffer): Promise<Buffer> {
  try {
    return await sharp(buffer, { animated: false })
      .rotate()
      .resize(900, 900, { fit: 'cover', position: 'attention' })
      .webp({ quality: 88, effort: 4 })
      .toBuffer();
  } catch {
    throw new ImageInputError('图片无法读取，请换一张图片');
  }
}
