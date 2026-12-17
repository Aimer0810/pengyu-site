import type {
  BlogRecord,
  ContentKind,
  EntrySummary,
  WorkRecord,
} from './content';
import type { ProfileData } from './profile';

export class StoreError extends Error {}

export interface ContentStore {
  list(kind: ContentKind): Promise<EntrySummary[]>;
  get(kind: ContentKind, slug: string): Promise<BlogRecord | WorkRecord | null>;
  create(kind: ContentKind, record: BlogRecord | WorkRecord): Promise<void>;
  update(kind: ContentKind, slug: string, record: BlogRecord | WorkRecord): Promise<void>;
  remove(kind: ContentKind, slug: string): Promise<void>;
  getProfile(): Promise<ProfileData>;
  saveProfile(profile: ProfileData): Promise<void>;
  readBinary(repoPath: string): Promise<Buffer | null>;
  writeBinary(repoPath: string, data: Buffer): Promise<void>;
  exists(repoPath: string): Promise<boolean>;
  /** Drop short-lived caches, e.g. when the user asks for a fresh list. */
  invalidate(): void;
}
