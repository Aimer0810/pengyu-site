export interface Experience {
  period: string;
  title: string;
  description: string;
}

export interface ProfileData {
  name: string;
  role: string;
  tagline: string;
  city: string;
  email: string;
  github: string;
  description: string;
  photo: {
    alt: string;
    caption: string;
  };
  intro: {
    before: string;
    highlight: string;
    after: string;
  };
  aboutLead: string;
  stickyNotes: string[];
  experiences: Experience[];
  tools: string[];
}

export class ProfileInputError extends Error {}

function requiredText(input: Record<string, unknown>, key: string, label: string, max: number): string {
  const value = input[key];
  if (typeof value !== 'string' || !value.trim()) throw new ProfileInputError(`${label}不能为空`);
  const text = value.trim();
  if (text.length > max) throw new ProfileInputError(`${label}不能超过 ${max} 个字符`);
  return text;
}

function optionalText(input: Record<string, unknown>, key: string, label: string, max: number): string {
  const value = input[key];
  if (value == null) return '';
  if (typeof value !== 'string') throw new ProfileInputError(`${label}必须是文本`);
  const text = value.trim();
  if (text.length > max) throw new ProfileInputError(`${label}不能超过 ${max} 个字符`);
  return text;
}

function textList(input: Record<string, unknown>, key: string, label: string, maxItems: number, maxLength: number): string[] {
  const value = input[key];
  if (value == null) return [];
  if (!Array.isArray(value)) throw new ProfileInputError(`${label}格式不正确`);
  const list = value.map((item) => {
    if (typeof item !== 'string') throw new ProfileInputError(`${label}必须是文本列表`);
    // Sticky notes intentionally keep their internal newlines.
    const text = item.replace(/\r\n/g, '\n').trim();
    if (text.length > maxLength) throw new ProfileInputError(`${label}单条不能超过 ${maxLength} 个字符`);
    return text;
  });
  if (list.length > maxItems) throw new ProfileInputError(`${label}最多 ${maxItems} 项`);
  return list.filter(Boolean);
}

function objectInput(input: Record<string, unknown>, key: string, label: string): Record<string, unknown> {
  const value = input[key];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ProfileInputError(`${label}格式不正确`);
  }
  return value as Record<string, unknown>;
}

export function parseProfileInput(input: unknown): ProfileData {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ProfileInputError('个人资料格式不正确');
  }
  const data = input as Record<string, unknown>;
  const photo = objectInput(data, 'photo', '照片信息');
  const intro = objectInput(data, 'intro', '介绍文案');

  const name = requiredText(data, 'name', '名字', 40);
  const role = optionalText(data, 'role', '职业', 40);
  const tagline = optionalText(data, 'tagline', '一句话简介', 80);
  const city = optionalText(data, 'city', '城市', 40);
  const email = requiredText(data, 'email', '邮箱', 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ProfileInputError('邮箱格式不正确');
  const github = optionalText(data, 'github', 'GitHub 链接', 300);
  if (github && !/^https?:\/\//i.test(github)) throw new ProfileInputError('GitHub 链接必须以 http:// 或 https:// 开头');
  const description = optionalText(data, 'description', '站点描述', 300);

  const experiencesValue = data.experiences;
  if (experiencesValue != null && !Array.isArray(experiencesValue)) {
    throw new ProfileInputError('经历列表格式不正确');
  }
  const experiences: Experience[] = [];
  for (const item of (experiencesValue as unknown[]) ?? []) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new ProfileInputError('经历列表格式不正确');
    }
    const row = item as Record<string, unknown>;
    experiences.push({
      period: optionalText(row, 'period', '经历时间', 60),
      title: optionalText(row, 'title', '经历标题', 100),
      description: optionalText(row, 'description', '经历描述', 600),
    });
  }
  if (experiences.length > 20) throw new ProfileInputError('经历最多 20 条');

  return {
    name,
    role,
    tagline,
    city,
    email,
    github,
    description,
    photo: {
      alt: requiredText(photo, 'alt', '照片 alt', 200),
      caption: optionalText(photo, 'caption', '照片说明', 40),
    },
    intro: {
      before: optionalText(intro, 'before', '介绍前半句', 80),
      highlight: requiredText(intro, 'highlight', '荧光笔高亮文字', 30),
      after: optionalText(intro, 'after', '介绍后半句', 200),
    },
    aboutLead: optionalText(data, 'aboutLead', '关于我简介', 600),
    stickyNotes: textList(data, 'stickyNotes', '便签', 8, 80),
    experiences,
    tools: textList(data, 'tools', '工具', 30, 40),
  };
}

/** Coerce a JSON file on disk into the shape used by the admin API. */
export function normalizeProfile(input: unknown): ProfileData {
  const data = input && typeof input === 'object' && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : {};
  const read = (value: unknown) => (typeof value === 'string' ? value : '');
  const photo = data.photo && typeof data.photo === 'object' ? (data.photo as Record<string, unknown>) : {};
  const intro = data.intro && typeof data.intro === 'object' ? (data.intro as Record<string, unknown>) : {};
  const notes = Array.isArray(data.stickyNotes) ? data.stickyNotes.filter((item): item is string => typeof item === 'string') : [];
  const tools = Array.isArray(data.tools) ? data.tools.filter((item): item is string => typeof item === 'string') : [];
  const experiences = Array.isArray(data.experiences)
    ? data.experiences
        .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
        .map((item) => ({
          period: read(item.period),
          title: read(item.title),
          description: read(item.description),
        }))
    : [];

  return {
    name: read(data.name),
    role: read(data.role),
    tagline: read(data.tagline),
    city: read(data.city),
    email: read(data.email),
    github: read(data.github),
    description: read(data.description),
    photo: {
      alt: read(photo.alt),
      caption: read(photo.caption),
    },
    intro: {
      before: read(intro.before),
      highlight: read(intro.highlight),
      after: read(intro.after),
    },
    aboutLead: read(data.aboutLead),
    stickyNotes: notes,
    experiences,
    tools,
  };
}
