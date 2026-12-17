import { access, mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  parseBlogFile,
  parseWorkFile,
  serializeBlog,
  serializeWork,
  summarizeBlog,
  summarizeWork,
  type BlogRecord,
  type ContentKind,
  type EntrySummary,
  type WorkRecord,
} from './content';
import { normalizeProfile, type ProfileData } from './profile';
import { getAdminConfig } from './env';
import { GitHubStore, resolveGitHubConfig } from './github';
import { StoreError, type ContentStore } from './storeTypes';

export { StoreError } from './storeTypes';
export type { ContentStore } from './storeTypes';

const root = process.cwd();

function repoFile(relative: string): string {
  const target = path.resolve(root, relative);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new StoreError('文件路径不在项目目录内');
  }
  return target;
}

async function isFile(target: string): Promise<boolean> {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

class LocalStore implements ContentStore {
  private contentDir(kind: ContentKind) {
    return path.join(root, 'src', 'content', kind);
  }

  private entryPath(kind: ContentKind, slug: string) {
    return path.join(this.contentDir(kind), `${slug}.md`);
  }

  async list(kind: ContentKind): Promise<EntrySummary[]> {
    const dir = this.contentDir(kind);
    const files = (await readdir(dir)).filter((name) => name.endsWith('.md'));
    const summaries: EntrySummary[] = [];
    for (const file of files) {
      try {
        const source = await readFile(path.join(dir, file), 'utf8');
        const slug = file.replace(/\.md$/, '');
        if (kind === 'blog') summaries.push(summarizeBlog(parseBlogFile(slug, source)));
        else summaries.push(summarizeWork(parseWorkFile(slug, source)));
      } catch {
        // A broken file should not take the whole admin list down.
      }
    }
    return summaries.sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.title.localeCompare(b.title, 'zh'));
  }

  async get(kind: ContentKind, slug: string): Promise<BlogRecord | WorkRecord | null> {
    try {
      const source = await readFile(this.entryPath(kind, slug), 'utf8');
      return kind === 'blog' ? parseBlogFile(slug, source) : parseWorkFile(slug, source);
    } catch {
      return null;
    }
  }

  async create(kind: ContentKind, record: BlogRecord | WorkRecord): Promise<void> {
    const dir = this.contentDir(kind);
    await mkdir(dir, { recursive: true });
    const slug = record.slug;
    if ((await isFile(path.join(dir, `${slug}.md`))) || (await isFile(path.join(dir, `${slug}.mdx`)))) {
      throw new StoreError('这个 slug 已存在');
    }
    const source = kind === 'blog' ? serializeBlog(record as BlogRecord) : serializeWork(record as WorkRecord);
    await writeFile(this.entryPath(kind, slug), source, 'utf8');
  }

  async update(kind: ContentKind, slug: string, record: BlogRecord | WorkRecord): Promise<void> {
    if (!(await isFile(this.entryPath(kind, slug)))) throw new StoreError('内容不存在');
    const source = kind === 'blog' ? serializeBlog(record as BlogRecord) : serializeWork(record as WorkRecord);
    await writeFile(this.entryPath(kind, slug), source, 'utf8');
  }

  async remove(kind: ContentKind, slug: string): Promise<void> {
    try {
      await unlink(this.entryPath(kind, slug));
    } catch {
      throw new StoreError('内容不存在');
    }
  }

  async getProfile(): Promise<ProfileData> {
    const source = await readFile(repoFile('src/data/site.json'), 'utf8');
    return normalizeProfile(JSON.parse(source));
  }

  async saveProfile(profile: ProfileData): Promise<void> {
    await writeFile(repoFile('src/data/site.json'), `${JSON.stringify(profile, null, 2)}\n`, 'utf8');
  }

  async readBinary(repoPath: string): Promise<Buffer | null> {
    try {
      return await readFile(repoFile(repoPath));
    } catch {
      return null;
    }
  }

  async writeBinary(repoPath: string, data: Buffer): Promise<void> {
    const target = repoFile(repoPath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, data);
  }

  async exists(repoPath: string): Promise<boolean> {
    return isFile(repoFile(repoPath));
  }

  invalidate(): void {
    // Local files are read fresh on every call, so there is nothing to clear.
  }
}

let cached: { key: string; store: ContentStore } | null = null;

export function getStore(): ContentStore {
  const config = getAdminConfig();
  const key =
    config.store === 'github'
      ? `github:${config.githubRepo}@${config.githubBranch}:${config.githubToken}`
      : 'local';
  if (cached?.key === key) return cached.store;

  const store: ContentStore = config.store === 'github' ? new GitHubStore(resolveGitHubConfig()) : new LocalStore();
  cached = { key, store };
  return store;
}
