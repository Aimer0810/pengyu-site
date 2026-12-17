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
import { readEnv } from './env';
import { StoreError, type ContentStore } from './storeTypes';

const CACHE_TTL_MS = 5 * 60_000;
const MAX_BINARY_CACHE_BYTES = 24 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 20_000;

interface GitHubConfig {
  token: string;
  repo: string;
  branch: string;
  apiBase: string;
}

interface FileMeta {
  sha: string;
  size: number;
}

interface TextEntry {
  sha: string;
  text: string;
  fetchedAt: number;
}

interface BinaryEntry {
  data: Buffer;
  fetchedAt: number;
}

interface ListEntry {
  at: number;
  items: EntrySummary[];
}

export function resolveGitHubConfig(): GitHubConfig {
  const token = readEnv('GITHUB_TOKEN').trim();
  const repo = readEnv('GITHUB_REPO').trim();
  const branch = readEnv('GITHUB_BRANCH', 'main').trim() || 'main';
  const apiBase = readEnv('GITHUB_API_URL', 'https://api.github.com').trim().replace(/\/+$/, '') || 'https://api.github.com';
  if (!token) throw new StoreError('GitHub 模式缺少 GITHUB_TOKEN');
  if (!repo) throw new StoreError('GitHub 模式缺少 GITHUB_REPO，例如 Aimer0810/pengyu-site');
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
    throw new StoreError('GITHUB_REPO 格式应为 owner/repo');
  }
  return { token, repo, branch, apiBase };
}

function label(kind: ContentKind): string {
  return kind === 'blog' ? '文章' : '作品';
}

function entryPath(kind: ContentKind, slug: string): string {
  return `src/content/${kind}/${slug}.md`;
}

export class GitHubStore implements ContentStore {
  private config: GitHubConfig;
  private textCache = new Map<string, TextEntry>();
  private metaCache = new Map<string, { at: number; meta: FileMeta | null }>();
  private binaryCache = new Map<string, BinaryEntry>();
  private binaryBytes = 0;
  private listCache = new Map<ContentKind, ListEntry>();

  constructor(config: GitHubConfig) {
    this.config = config;
  }

  private contentsUrl(repoPath: string, withRef = true): string {
    const encoded = repoPath.split('/').map(encodeURIComponent).join('/');
    const base = `${this.config.apiBase}/repos/${this.config.repo}/contents/${encoded}`;
    return withRef ? `${base}?ref=${encodeURIComponent(this.config.branch)}` : base;
  }

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    try {
      return await fetch(url, {
        ...init,
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          Authorization: `Bearer ${this.config.token}`,
          'User-Agent': 'pengyu-site-admin',
          ...(init.headers ?? {}),
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new StoreError('无法连接 GitHub，请检查服务器网络后重试');
    }
  }

  private async raiseFor(status: number, repoPath: string, response: Response): Promise<never> {
    if (status === 401) throw new StoreError('GitHub token 无效或已过期');
    if (status === 403) {
      const remaining = response.headers.get('x-ratelimit-remaining');
      if (remaining === '0') throw new StoreError('GitHub API 额度用完了，请稍等几分钟再试');
      throw new StoreError('GitHub 拒绝访问：请确认 token 有该仓库 Contents 的读写权限');
    }
    if (status === 404) throw new StoreError('GitHub 上找不到对应文件或仓库，请检查 GITHUB_REPO / GITHUB_BRANCH 和分支权限');
    if (status === 409) throw new StoreError('GitHub 上的文件已被修改，请刷新后再保存');
    if (status === 422) {
      let message = '';
      try {
        const body = (await response.json()) as { message?: unknown };
        if (typeof body.message === 'string') message = body.message;
      } catch {
        // Ignore a non-JSON error body.
      }
      throw new StoreError(message ? `GitHub 拒绝了这次修改：${message}` : 'GitHub 拒绝了这次修改');
    }
    throw new StoreError(`GitHub 请求失败（${status}）：${repoPath}`);
  }

  private async fetchMetadata(repoPath: string, useCache = true): Promise<FileMeta | null> {
    if (useCache) {
      const cached = this.metaCache.get(repoPath);
      if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.meta;
    }
    const response = await this.request(this.contentsUrl(repoPath));
    if (response.status === 404) {
      this.metaCache.set(repoPath, { at: Date.now(), meta: null });
      return null;
    }
    if (!response.ok) await this.raiseFor(response.status, repoPath, response);
    const data = (await response.json()) as Record<string, unknown> | unknown[];
    const meta =
      !Array.isArray(data) && data && data.type === 'file' && typeof data.sha === 'string'
        ? { sha: data.sha, size: typeof data.size === 'number' ? data.size : 0 }
        : null;
    this.metaCache.set(repoPath, { at: Date.now(), meta });
    return meta;
  }

  private async fetchBlob(sha: string, repoPath: string): Promise<Buffer> {
    const response = await this.request(`${this.config.apiBase}/repos/${this.config.repo}/git/blobs/${sha}`);
    if (!response.ok) await this.raiseFor(response.status, repoPath, response);
    const data = (await response.json()) as { content?: unknown; encoding?: unknown };
    if (typeof data.content !== 'string') throw new StoreError(`GitHub 返回了无法识别的文件内容：${repoPath}`);
    return Buffer.from(data.content, 'base64');
  }

  private async getText(repoPath: string): Promise<{ sha: string; text: string } | null> {
    const cached = this.textCache.get(repoPath);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached;
    const response = await this.request(this.contentsUrl(repoPath));
    if (response.status === 404) return null;
    if (!response.ok) await this.raiseFor(response.status, repoPath, response);
    const data = (await response.json()) as Record<string, unknown>;
    if (!data || data.type !== 'file' || typeof data.sha !== 'string') return null;

    let buffer: Buffer;
    if (typeof data.content === 'string' && data.content.length > 0) {
      buffer = Buffer.from(data.content, 'base64');
    } else {
      // The Contents API omits content for files larger than 1 MB; use the blob API then.
      buffer = await this.fetchBlob(data.sha, repoPath);
    }
    const entry: TextEntry = { sha: data.sha, text: buffer.toString('utf8'), fetchedAt: Date.now() };
    this.textCache.set(repoPath, entry);
    this.metaCache.set(repoPath, { at: entry.fetchedAt, meta: { sha: data.sha, size: buffer.length } });
    return entry;
  }

  private async fetchDirectory(repoPath: string): Promise<string[]> {
    const response = await this.request(this.contentsUrl(repoPath));
    if (response.status === 404) return [];
    if (!response.ok) await this.raiseFor(response.status, repoPath, response);
    const data = (await response.json()) as unknown;
    if (!Array.isArray(data)) return [];
    return data
      .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
      .filter((entry) => entry.type === 'file' && typeof entry.name === 'string')
      .map((entry) => entry.name as string);
  }

  private clearCaches(): void {
    this.textCache.clear();
    this.metaCache.clear();
    this.binaryCache.clear();
    this.binaryBytes = 0;
    this.listCache.clear();
  }

  private async putFile(repoPath: string, data: Buffer, message: string, sha?: string): Promise<void> {
    const body: Record<string, unknown> = {
      message,
      content: data.toString('base64'),
      branch: this.config.branch,
    };
    if (sha) body.sha = sha;
    const response = await this.request(this.contentsUrl(repoPath, false), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!response.ok) await this.raiseFor(response.status, repoPath, response);
    this.clearCaches();
  }

  async list(kind: ContentKind): Promise<EntrySummary[]> {
    const cached = this.listCache.get(kind);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.items;

    const dir = `src/content/${kind}`;
    const names = (await this.fetchDirectory(dir)).filter((name) => name.endsWith('.md'));
    const summaries: EntrySummary[] = [];
    const batchSize = 4;
    for (let index = 0; index < names.length; index += batchSize) {
      const batch = names.slice(index, index + batchSize);
      const results = await Promise.all(
        batch.map(async (name) => {
          try {
            const file = await this.getText(`${dir}/${name}`);
            if (!file) return null;
            const slug = name.replace(/\.md$/, '');
            return kind === 'blog'
              ? summarizeBlog(parseBlogFile(slug, file.text))
              : summarizeWork(parseWorkFile(slug, file.text));
          } catch (error) {
            if (error instanceof StoreError) throw error;
            // A broken Markdown file should not hide the rest of the list.
            return null;
          }
        }),
      );
      for (const item of results) if (item) summaries.push(item);
    }
    summaries.sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.title.localeCompare(b.title, 'zh'));
    this.listCache.set(kind, { at: Date.now(), items: summaries });
    return summaries;
  }

  async get(kind: ContentKind, slug: string): Promise<BlogRecord | WorkRecord | null> {
    const file = await this.getText(entryPath(kind, slug));
    if (!file) return null;
    return kind === 'blog' ? parseBlogFile(slug, file.text) : parseWorkFile(slug, file.text);
  }

  async create(kind: ContentKind, record: BlogRecord | WorkRecord): Promise<void> {
    const slug = record.slug;
    const mdPath = entryPath(kind, slug);
    const mdxPath = `src/content/${kind}/${slug}.mdx`;
    const [mdMeta, mdxMeta] = await Promise.all([
      this.fetchMetadata(mdPath, false),
      this.fetchMetadata(mdxPath, false),
    ]);
    if (mdMeta || mdxMeta) throw new StoreError('这个 slug 已存在');
    const source = kind === 'blog' ? serializeBlog(record as BlogRecord) : serializeWork(record as WorkRecord);
    await this.putFile(mdPath, Buffer.from(source, 'utf8'), `content: 新建${label(kind)} ${slug}`);
  }

  async update(kind: ContentKind, slug: string, record: BlogRecord | WorkRecord): Promise<void> {
    const mdPath = entryPath(kind, slug);
    const meta = await this.fetchMetadata(mdPath, false);
    if (!meta) throw new StoreError('内容不存在');
    const source = kind === 'blog' ? serializeBlog(record as BlogRecord) : serializeWork(record as WorkRecord);
    await this.putFile(mdPath, Buffer.from(source, 'utf8'), `content: 更新${label(kind)} ${slug}`, meta.sha);
  }

  async remove(kind: ContentKind, slug: string): Promise<void> {
    const mdPath = entryPath(kind, slug);
    const meta = await this.fetchMetadata(mdPath, false);
    if (!meta) throw new StoreError('内容不存在');
    const response = await this.request(this.contentsUrl(mdPath, false), {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `content: 删除${label(kind)} ${slug}`,
        sha: meta.sha,
        branch: this.config.branch,
      }),
    });
    if (!response.ok) await this.raiseFor(response.status, mdPath, response);
    this.clearCaches();
  }

  async getProfile(): Promise<ProfileData> {
    const file = await this.getText('src/data/site.json');
    if (!file) throw new StoreError('GitHub 上找不到 src/data/site.json');
    try {
      return normalizeProfile(JSON.parse(file.text));
    } catch {
      throw new StoreError('src/data/site.json 不是有效的 JSON');
    }
  }

  async saveProfile(profile: ProfileData): Promise<void> {
    const repoPath = 'src/data/site.json';
    const meta = await this.fetchMetadata(repoPath, false);
    // If the file is missing on GitHub, PUT without sha would create it; requiring it here
    // catches a wrong repo/branch instead of silently writing to an unexpected place.
    if (!meta) throw new StoreError('GitHub 上找不到 src/data/site.json');
    const source = `${JSON.stringify(profile, null, 2)}\n`;
    await this.putFile(repoPath, Buffer.from(source, 'utf8'), 'content: 更新个人资料', meta.sha);
  }

  async readBinary(repoPath: string): Promise<Buffer | null> {
    const cached = this.binaryCache.get(repoPath);
    if (cached) {
      if (Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.data;
      this.binaryCache.delete(repoPath);
      this.binaryBytes -= cached.data.length;
    }
    const response = await this.request(this.contentsUrl(repoPath), {
      headers: { Accept: 'application/vnd.github.raw+json' },
    });
    if (response.status === 404) return null;
    if (!response.ok) await this.raiseFor(response.status, repoPath, response);
    const data = Buffer.from(await response.arrayBuffer());
    this.binaryCache.set(repoPath, { data, fetchedAt: Date.now() });
    this.binaryBytes += data.length;
    for (const [key, entry] of this.binaryCache) {
      if (this.binaryBytes <= MAX_BINARY_CACHE_BYTES) break;
      this.binaryCache.delete(key);
      this.binaryBytes -= entry.data.length;
    }
    return data;
  }

  async writeBinary(repoPath: string, data: Buffer): Promise<void> {
    const meta = await this.fetchMetadata(repoPath, false);
    await this.putFile(repoPath, data, `content: 上传图片 ${path.posix.basename(repoPath)}`, meta?.sha);
  }

  async exists(repoPath: string): Promise<boolean> {
    return Boolean(await this.fetchMetadata(repoPath));
  }

  invalidate(): void {
    this.clearCaches();
  }
}
