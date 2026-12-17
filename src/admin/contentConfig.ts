import type { ContentKind } from './types';

export type FieldType =
  | 'text'
  | 'url'
  | 'date'
  | 'textarea'
  | 'tags'
  | 'checkbox'
  | 'image'
  | 'gallery'
  | 'markdown'
  | 'slug';

export interface FieldConfig {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  hint?: string;
  placeholder?: string;
  rows?: number;
  wide?: boolean;
}

export const contentConfig: Record<
  ContentKind,
  {
    resource: 'articles' | 'works';
    singular: string;
    newLabel: string;
    description: string;
    fields: FieldConfig[];
    defaults: Record<string, unknown>;
  }
> = {
  blog: {
    resource: 'articles',
    singular: '文章',
    newLabel: '新建文章',
    description: '写文章、改摘要、换封面；草稿不会出现在公开页面。',
    fields: [
      {
        name: 'slug',
        label: 'Slug',
        type: 'slug',
        required: true,
        hint: '网址里用的短名，只能小写字母、数字、连字符；创建后不可修改',
        placeholder: 'my-new-post',
      },
      { name: 'title', label: '标题', type: 'text', required: true, wide: true },
      { name: 'summary', label: '摘要', type: 'textarea', required: true, wide: true, rows: 3 },
      { name: 'date', label: '发布日期', type: 'date', required: true },
      { name: 'updated', label: '更新日期（可选）', type: 'date' },
      { name: 'category', label: '分类', type: 'text', placeholder: '未分类' },
      { name: 'tags', label: '标签', type: 'tags', hint: '多个标签用逗号分隔' },
      { name: 'cover', label: '封面图（可选）', type: 'image', wide: true, hint: '填了封面就要写 alt' },
      { name: 'coverAlt', label: '封面 alt', type: 'text', wide: true, placeholder: '描述封面图里的内容' },
      { name: 'featured', label: '设为推荐', type: 'checkbox' },
      {
        name: 'draft',
        label: '保存为草稿',
        type: 'checkbox',
        hint: '草稿不会出现在首页、文章列表、分类标签、归档和 RSS 里',
      },
      { name: 'body', label: '正文', type: 'markdown', wide: true },
    ],
    defaults: {
      slug: '',
      title: '',
      summary: '',
      date: new Date().toISOString().slice(0, 10),
      updated: '',
      category: '未分类',
      tags: '',
      cover: '',
      coverAlt: '',
      featured: false,
      draft: true,
      body: '',
    },
  },
  work: {
    resource: 'works',
    singular: '作品',
    newLabel: '新建作品',
    description: '项目卡片数据、角色/背景/成果、截图和详情正文。',
    fields: [
      {
        name: 'slug',
        label: 'Slug',
        type: 'slug',
        required: true,
        hint: '网址里用的短名，只能小写字母、数字、连字符；创建后不可修改',
        placeholder: 'my-new-project',
      },
      { name: 'title', label: '标题', type: 'text', required: true, wide: true },
      { name: 'summary', label: '摘要', type: 'textarea', required: true, wide: true, rows: 3 },
      { name: 'date', label: '日期', type: 'date', required: true },
      { name: 'tags', label: '标签', type: 'tags', hint: '多个标签用逗号分隔' },
      { name: 'cover', label: '封面图', type: 'image', required: true, wide: true },
      { name: 'coverAlt', label: '封面 alt', type: 'text', required: true, wide: true, placeholder: '描述封面截图里的内容' },
      { name: 'status', label: '状态', type: 'text', placeholder: '最近在做' },
      { name: 'role', label: '我的角色', type: 'text', required: true, wide: true },
      { name: 'background', label: '背景', type: 'textarea', required: true, wide: true, rows: 3 },
      { name: 'outcome', label: '成果', type: 'textarea', required: true, wide: true, rows: 3 },
      { name: 'link', label: '项目链接（可选）', type: 'url', wide: true, placeholder: 'https://…' },
      { name: 'featured', label: '设为推荐', type: 'checkbox' },
      { name: 'gallery', label: '截图', type: 'gallery', wide: true, hint: '每张截图都要写 alt；最多 12 张' },
      { name: 'body', label: '补充正文', type: 'markdown', wide: true },
    ],
    defaults: {
      slug: '',
      title: '',
      summary: '',
      date: new Date().toISOString().slice(0, 10),
      tags: '',
      cover: '',
      coverAlt: '',
      status: '最近在做',
      role: '',
      background: '',
      outcome: '',
      link: '',
      featured: false,
      gallery: [],
      body: '',
    },
  },
};

export function formFromEntry(kind: ContentKind, data: Record<string, unknown>): Record<string, unknown> {
  const base = { ...contentConfig[kind].defaults, ...data };
  base.tags = Array.isArray(data.tags) ? data.tags.join(', ') : '';
  if (kind === 'blog') {
    base.cover = data.cover ?? '';
    base.coverAlt = data.coverAlt ?? '';
    base.updated = data.updated ?? '';
  } else {
    base.cover = data.cover ?? '';
    base.coverAlt = data.coverAlt ?? '';
    base.link = data.link ?? '';
    base.gallery = Array.isArray(data.gallery) ? data.gallery : [];
  }
  return base;
}

export function payloadFromForm(kind: ContentKind, form: Record<string, unknown>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const field of contentConfig[kind].fields) {
    if (field.name === 'slug' || field.name === 'body') continue;
    const value = form[field.name];
    if (field.type === 'tags') {
      payload.tags = String(value ?? '')
        .split(/[,，]/)
        .map((item) => item.trim())
        .filter(Boolean);
    } else if (field.type === 'checkbox') {
      payload[field.name] = Boolean(value);
    } else {
      payload[field.name] = value ?? '';
    }
  }
  payload.body = String(form.body ?? '');
  return payload;
}
