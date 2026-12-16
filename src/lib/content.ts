import { getCollection, type CollectionEntry } from 'astro:content';

export type WorkEntry = CollectionEntry<'work'>;
export type BlogEntry = CollectionEntry<'blog'>;

const byDateDesc = (a: { data: { date: Date } }, b: { data: { date: Date } }) =>
  b.data.date.valueOf() - a.data.date.valueOf();

export async function getPublishedPosts(): Promise<BlogEntry[]> {
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  return posts.sort(byDateDesc);
}

export async function getWorks(): Promise<WorkEntry[]> {
  const works = await getCollection('work');
  return works.sort(byDateDesc);
}

export async function getLatestWork(): Promise<WorkEntry | undefined> {
  return (await getWorks())[0];
}

export async function getLatestPost(): Promise<BlogEntry | undefined> {
  return (await getPublishedPosts())[0];
}

export async function getLastUpdatedDate(): Promise<Date> {
  const [posts, works] = await Promise.all([getPublishedPosts(), getWorks()]);
  const dates = [
    ...posts.map((post) => post.data.updated ?? post.data.date),
    ...works.map((work) => work.data.date),
  ];
  if (dates.length === 0) return new Date();
  return new Date(Math.max(...dates.map((date) => date.valueOf())));
}

export function formatDate(date: Date): string {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('.');
}

export function formatMonth(date: Date): string {
  return [date.getUTCFullYear(), String(date.getUTCMonth() + 1).padStart(2, '0')].join('.');
}

export function readingTime(body: string | undefined): number {
  const text = (body ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_|~-]/g, ' ');

  const cjk = (text.match(/[\u3400-\u9fff]/g) ?? []).length;
  const latin = (text.replace(/[\u3400-\u9fff]/g, ' ').match(/[A-Za-z0-9]+/g) ?? []).length;

  return Math.max(1, Math.ceil(cjk / 300 + latin / 180));
}

export function toTaxonomySlug(value: string): string {
  return value.trim().replace(/[\s/]+/g, '-');
}

export function taxonomyHref(kind: 'category' | 'tag', name: string): string {
  return `/blog/${kind}/${encodeURIComponent(toTaxonomySlug(name))}/`;
}

export interface TaxonomyItem {
  name: string;
  slug: string;
  href: string;
  count: number;
}

export async function getBlogTaxonomies(): Promise<{
  categories: TaxonomyItem[];
  tags: TaxonomyItem[];
}> {
  const posts = await getPublishedPosts();

  const collect = (values: string[], kind: 'category' | 'tag') => {
    const counts = new Map<string, number>();
    for (const value of values) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([name, count]) => ({
        name,
        count,
        slug: toTaxonomySlug(name),
        href: `/blog/${kind}/${encodeURIComponent(toTaxonomySlug(name))}/`,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  };

  return {
    categories: collect(
      posts.map((post) => post.data.category),
      'category',
    ),
    tags: collect(
      posts.flatMap((post) => post.data.tags),
      'tag',
    ),
  };
}

export function groupPostsByYear(posts: BlogEntry[]): Array<{ year: string; posts: BlogEntry[] }> {
  const groups = new Map<string, BlogEntry[]>();
  for (const post of posts) {
    const year = String(post.data.date.getUTCFullYear());
    const list = groups.get(year) ?? [];
    list.push(post);
    groups.set(year, list);
  }
  return [...groups.entries()]
    .sort((a, b) => Number(b[0]) - Number(a[0]))
    .map(([year, list]) => ({ year, posts: list }));
}
