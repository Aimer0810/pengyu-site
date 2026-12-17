import matter from 'gray-matter';

export type ContentKind = 'blog' | 'work';

export interface GalleryImage {
  src: string;
  alt: string;
}

export interface BlogData {
  title: string;
  summary: string;
  date: string;
  updated?: string;
  category: string;
  tags: string[];
  cover?: string;
  coverAlt?: string;
  featured: boolean;
  draft: boolean;
}

export interface WorkData {
  title: string;
  summary: string;
  date: string;
  tags: string[];
  cover: string;
  coverAlt?: string;
  status: string;
  role: string;
  background: string;
  outcome: string;
  link?: string;
  featured: boolean;
  gallery: GalleryImage[];
}

export interface EntryRecord<T> {
  slug: string;
  data: T;
  body: string;
}

export type BlogRecord = EntryRecord<BlogData>;
export type WorkRecord = EntryRecord<WorkData>;

export interface EntrySummary {
  slug: string;
  title: string;
  date: string;
  category?: string;
  draft?: boolean;
  tags: string[];
  status?: string;
}

export class ContentInputError extends Error {}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const IMAGE_PATH_RE = /^\.\/_images\/[A-Za-z0-9._-]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function assertSlug(slug: unknown): string {
  if (typeof slug !== 'string' || !SLUG_RE.test(slug)) {
    throw new ContentInputError('slug 只能使用小写英文字母、数字和连字符，例如 my-new-post');
  }
  return slug;
}

function text(input: Record<string, unknown>, key: string, label: string, opts: { max?: number; optional?: boolean } = {}): string {
  const value = input[key];
  if (value == null || value === '') {
    if (opts.optional) return '';
    throw new ContentInputError(`${label}不能为空`);
  }
  if (typeof value !== 'string') throw new ContentInputError(`${label}必须是文本`);
  const trimmed = value.trim();
  if (!trimmed) {
    if (opts.optional) return '';
    throw new ContentInputError(`${label}不能为空`);
  }
  if (opts.max && trimmed.length > opts.max) {
    throw new ContentInputError(`${label}不能超过 ${opts.max} 个字符`);
  }
  return trimmed;
}

function optionalText(input: Record<string, unknown>, key: string, label: string, max = 2000): string | undefined {
  const value = text(input, key, label, { optional: true, max });
  return value || undefined;
}

function dateInput(input: Record<string, unknown>, key: string, label: string, opts: { optional?: boolean } = {}): string {
  const value = input[key];
  if (value == null || value === '') {
    if (opts.optional) return '';
    throw new ContentInputError(`${label}不能为空`);
  }
  if (typeof value !== 'string' || !DATE_RE.test(value) || Number.isNaN(Date.parse(value))) {
    throw new ContentInputError(`${label}必须是 YYYY-MM-DD 格式的有效日期`);
  }
  return value;
}

function stringList(input: Record<string, unknown>, key: string, label: string): string[] {
  const value = input[key];
  let entries: unknown[];
  if (value == null) entries = [];
  else if (Array.isArray(value)) entries = value;
  else if (typeof value === 'string') entries = value.split(/[,，]/);
  else throw new ContentInputError(`${label}格式不正确`);
  const result = entries
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
  if (result.length > 30) throw new ContentInputError(`${label}最多 30 个`);
  if (result.some((item) => item.length > 40)) throw new ContentInputError(`${label}单项不能超过 40 个字符`);
  return [...new Set(result)];
}

function booleanInput(input: Record<string, unknown>, key: string): boolean {
  return input[key] === true || input[key] === 'true';
}

function imagePath(input: Record<string, unknown>, key: string, label: string, required = false): string {
  const value = input[key];
  if (value == null || value === '') {
    if (required) throw new ContentInputError(`${label}不能为空`);
    return '';
  }
  if (typeof value !== 'string' || !IMAGE_PATH_RE.test(value)) {
    throw new ContentInputError(`${label}必须是 ./_images/ 下的图片文件`);
  }
  return value;
}

function bodyInput(input: Record<string, unknown>): string {
  const body = input.body;
  if (body == null) return '';
  if (typeof body !== 'string') throw new ContentInputError('正文必须是文本');
  if (body.length > 500_000) throw new ContentInputError('正文过长');
  return body.replace(/\r\n/g, '\n');
}

function normalizeDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  return '';
}

function normalizeString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function normalizeStringList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string');
  return [];
}

function normalizeImageList(value: unknown): GalleryImage[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const data = item as Record<string, unknown>;
      const src = normalizeString(data.src).replace(/^\.\//, './');
      const alt = normalizeString(data.alt);
      return src ? { src, alt } : null;
    })
    .filter((item): item is GalleryImage => Boolean(item));
}

export function parseBlogFile(slug: string, source: string): BlogRecord {
  const parsed = matter(source);
  const data = parsed.data as Record<string, unknown>;
  return {
    slug,
    data: {
      title: normalizeString(data.title),
      summary: normalizeString(data.summary),
      date: normalizeDate(data.date),
      updated: normalizeDate(data.updated) || undefined,
      category: normalizeString(data.category) || '未分类',
      tags: normalizeStringList(data.tags),
      cover: normalizeString(data.cover) || undefined,
      coverAlt: normalizeString(data.coverAlt) || undefined,
      featured: data.featured === true,
      draft: data.draft === true,
    },
    body: parsed.content.replace(/^\n+/, ''),
  };
}

export function parseWorkFile(slug: string, source: string): WorkRecord {
  const parsed = matter(source);
  const data = parsed.data as Record<string, unknown>;
  return {
    slug,
    data: {
      title: normalizeString(data.title),
      summary: normalizeString(data.summary),
      date: normalizeDate(data.date),
      tags: normalizeStringList(data.tags),
      cover: normalizeString(data.cover),
      coverAlt: normalizeString(data.coverAlt) || undefined,
      status: normalizeString(data.status) || '最近在做',
      role: normalizeString(data.role),
      background: normalizeString(data.background),
      outcome: normalizeString(data.outcome),
      link: normalizeString(data.link) || undefined,
      featured: data.featured === true,
      gallery: normalizeImageList(data.gallery),
    },
    body: parsed.content.replace(/^\n+/, ''),
  };
}

export function parseBlogInput(input: Record<string, unknown>): BlogData & { body: string } {
  const title = text(input, 'title', '标题', { max: 120 });
  const summary = text(input, 'summary', '摘要', { max: 500 });
  const date = dateInput(input, 'date', '日期');
  const updated = dateInput(input, 'updated', '更新日期', { optional: true });
  const category = optionalText(input, 'category', '分类', 40) || '未分类';
  const tags = stringList(input, 'tags', '标签');
  const cover = imagePath(input, 'cover', '封面图');
  const coverAlt = optionalText(input, 'coverAlt', '封面 alt', 300);
  if (cover && !coverAlt) throw new ContentInputError('填写封面图时请同时填写 alt 文本');
  return {
    title,
    summary,
    date,
    ...(updated ? { updated } : {}),
    category,
    tags,
    ...(cover ? { cover } : {}),
    ...(coverAlt ? { coverAlt } : {}),
    featured: booleanInput(input, 'featured'),
    draft: booleanInput(input, 'draft'),
    body: bodyInput(input),
  };
}

export function parseWorkInput(input: Record<string, unknown>): WorkData & { body: string } {
  const title = text(input, 'title', '标题', { max: 120 });
  const summary = text(input, 'summary', '摘要', { max: 500 });
  const date = dateInput(input, 'date', '日期');
  const tags = stringList(input, 'tags', '标签');
  const cover = imagePath(input, 'cover', '封面图', true);
  const coverAlt = optionalText(input, 'coverAlt', '封面 alt', 300);
  if (!coverAlt) throw new ContentInputError('请填写封面 alt 文本');
  const status = optionalText(input, 'status', '状态', 30) || '最近在做';
  const role = text(input, 'role', '我的角色', { max: 300 });
  const background = text(input, 'background', '背景', { max: 3000 });
  const outcome = text(input, 'outcome', '成果', { max: 3000 });
  const link = optionalText(input, 'link', '项目链接', 500);
  if (link && !/^https?:\/\//i.test(link)) throw new ContentInputError('项目链接必须以 http:// 或 https:// 开头');

  const galleryValue = input.gallery;
  if (galleryValue != null && !Array.isArray(galleryValue)) {
    throw new ContentInputError('截图字段格式不正确');
  }
  const gallery: GalleryImage[] = [];
  for (const item of (galleryValue as unknown[]) ?? []) {
    if (!item || typeof item !== 'object') throw new ContentInputError('截图字段格式不正确');
    const raw = item as Record<string, unknown>;
    const src = imagePath(raw, 'src', '截图');
    const alt = optionalText(raw, 'alt', '截图 alt', 300);
    if (!src) throw new ContentInputError('截图不能为空');
    if (!alt) throw new ContentInputError('每张截图都需要填写 alt 文本');
    gallery.push({ src, alt });
  }
  if (gallery.length > 12) throw new ContentInputError('截图最多 12 张');

  return {
    title,
    summary,
    date,
    tags,
    cover,
    coverAlt,
    status,
    role,
    background,
    outcome,
    ...(link ? { link } : {}),
    featured: booleanInput(input, 'featured'),
    gallery,
    body: bodyInput(input),
  };
}

export function summarizeBlog(record: BlogRecord): EntrySummary {
  return {
    slug: record.slug,
    title: record.data.title,
    date: record.data.date,
    category: record.data.category,
    draft: record.data.draft,
    tags: record.data.tags,
  };
}

export function summarizeWork(record: WorkRecord): EntrySummary {
  return {
    slug: record.slug,
    title: record.data.title,
    date: record.data.date,
    tags: record.data.tags,
    status: record.data.status,
  };
}

export function serializeBlog(record: BlogRecord): string {
  // gray-matter expects the content separately; keep a blank line after frontmatter.
  return matter.stringify(`\n${record.body.replace(/^\n+/, '')}`, record.data as unknown as Record<string, unknown>);
}

export function serializeWork(record: WorkRecord): string {
  return matter.stringify(`\n${record.body.replace(/^\n+/, '')}`, record.data as unknown as Record<string, unknown>);
}
