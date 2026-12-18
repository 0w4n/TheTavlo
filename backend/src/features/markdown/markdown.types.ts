export interface MarkdownFrontmatter {
  title?: string;
  summary?: string;
  description?: string;
  tags?: string[];
  order?: number;
  [key: string]: unknown;
}

export interface MarkdownDocumentMeta {
  /** Stable slug derived from the relative path (posix, no .md extension). */
  slug: string;
  /** Source-relative path (posix). */
  relativePath: string;
  /** File/directory source root label (configured source entry). */
  source: string;
  title: string;
  summary?: string;
  tags: string[];
  order?: number;
  frontmatter: MarkdownFrontmatter;
  updatedAt: string;
  sizeBytes: number;
}

export interface MarkdownDocument extends MarkdownDocumentMeta {
  html: string;
  /** Raw markdown is intentionally not exposed by default; kept internal in cache. */
}

export interface MarkdownSyncStatus {
  ready: boolean;
  watching: boolean;
  sourceDirs: string[];
  outputDir: string | null;
  documents: number;
  lastScanAt: string | null;
  lastError: string | null;
}

export interface MarkdownCacheEntry extends MarkdownDocument {
  hash: string;
  mtimeMs: number;
}
