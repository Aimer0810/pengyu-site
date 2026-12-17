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
  link?: string;
  featured: boolean;
  gallery: GalleryImage[];
}

export interface EntrySummary {
  slug: string;
  title: string;
  date: string;
  category?: string;
  draft?: boolean;
  tags: string[];
  status?: string;
}

export interface BlogRecord {
  slug: string;
  data: BlogData;
  body: string;
}

export interface WorkRecord {
  slug: string;
  data: WorkData;
  body: string;
}

export interface ProfileData {
  name: string;
  role: string;
  tagline: string;
  city: string;
  email: string;
  github: string;
  description: string;
  intro: { before: string; highlight: string; after: string };
  aboutLead: string;
  stickyNotes: string[];
}

export interface SessionInfo {
  authenticated: boolean;
  username: string | null;
  store: 'local' | 'github';
  configured: boolean;
}

export interface UploadResult {
  path?: string;
  mediaPath?: string;
  version?: number;
}
