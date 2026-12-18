export interface MarkdownFrontmatter {
  title?: string;
  summary?: string;
  description?: string;
  tags?: string[];
  order?: number;
  [key: string]: unknown;
}

export interface MarkdownDocMeta {
  slug: string;
  relativePath: string;
  source: string;
  title: string;
  summary?: string;
  tags: string[];
  order?: number;
  frontmatter: MarkdownFrontmatter;
  updatedAt: string;
  sizeBytes: number;
}

export interface MarkdownDoc extends MarkdownDocMeta {
  html: string;
}

export interface MarkdownStatus {
  ready: boolean;
  watching: boolean;
  sourceDirs: string[];
  outputMirrorEnabled: boolean;
  documents: number;
  lastScanAt: string | null;
  lastError: string | null;
}
