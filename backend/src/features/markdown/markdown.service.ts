import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import { isWithinRoot, type MarkdownConfig, type MarkdownSourceEntry } from "./markdown.config.js";
import { hashContent, normalizeRelativePath, renderMarkdownDocument, slugFromRelativePath } from "./markdown.parser.js";
import type { MarkdownCacheEntry, MarkdownDocument, MarkdownDocumentMeta, MarkdownSyncStatus } from "./markdown.types.js";

const IGNORED_DIR_NAMES = new Set([".git", "node_modules", ".next", "dist", "build", ".turbo", ".cache"]);

function isIgnoredPath(absolutePath: string): boolean {
  const parts = absolutePath.split(path.sep);
  return parts.some((part) => IGNORED_DIR_NAMES.has(part) || (part.startsWith(".") && part !== "." && part !== ".."));
}

function isMarkdownFile(filePath: string): boolean {
  return filePath.toLowerCase().endsWith(".md");
}

async function atomicWriteFile(targetPath: string, content: string): Promise<void> {
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  const tmp = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
  await fs.writeFile(tmp, content, "utf8");
  await fs.rename(tmp, targetPath);
}

function toMeta(entry: MarkdownCacheEntry): MarkdownDocumentMeta {
  const { html: _html, hash: _hash, mtimeMs: _mtimeMs, ...meta } = entry;
  return meta;
}

export class MarkdownContentService {
  private readonly cache = new Map<string, MarkdownCacheEntry>();
  private lastScanAt: Date | null = null;
  private lastError: string | null = null;
  private ready = false;
  private watching = false;

  constructor(private readonly config: MarkdownConfig) {}

  getConfig(): MarkdownConfig {
    return this.config;
  }

  setWatching(watching: boolean) {
    this.watching = watching;
  }

  getStatus(): MarkdownSyncStatus {
    return {
      ready: this.ready,
      watching: this.watching,
      sourceDirs: this.config.sourceEntries.map((s) => s.label),
      outputDir: this.config.outputDir,
      documents: this.cache.size,
      lastScanAt: this.lastScanAt?.toISOString() ?? null,
      lastError: this.lastError,
    };
  }

  list(): MarkdownDocumentMeta[] {
    return Array.from(this.cache.values())
      .map(toMeta)
      .sort((a, b) => {
        const ao = a.order ?? Number.MAX_SAFE_INTEGER;
        const bo = b.order ?? Number.MAX_SAFE_INTEGER;
        if (ao !== bo) return ao - bo;
        return a.title.localeCompare(b.title) || a.slug.localeCompare(b.slug);
      });
  }

  getBySlug(slug: string): MarkdownDocument | null {
    const key = normalizeRelativePath(slug).toLowerCase();
    const entry = this.cache.get(key);
    if (!entry) return null;
    const { hash: _hash, mtimeMs: _mtimeMs, ...doc } = entry;
    return doc;
  }

  async init(): Promise<void> {
    await this.scanAll();
    this.ready = true;
  }

  async resync(): Promise<MarkdownSyncStatus> {
    await this.scanAll();
    return this.getStatus();
  }

  async scanAll(): Promise<void> {
    const next = new Map<string, MarkdownCacheEntry>();
    const errors: string[] = [];

    for (const source of this.config.sourceEntries) {
      try {
        if (source.kind === "file") {
          const doc = await this.loadFile(source, source.absolutePath);
          if (doc) next.set(doc.slug, doc);
        } else {
          await this.scanDir(source, source.absolutePath, next, errors);
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        errors.push(`${source.label}: ${msg}`);
        console.error(`[markdown] Error escaneando fuente ${source.label}:`, error);
      }
    }

    this.cache.clear();
    for (const [k, v] of next) this.cache.set(k, v);
    this.lastScanAt = new Date();
    this.lastError = errors.length > 0 ? errors.slice(0, 3).join(" | ") : null;

    if (this.config.outputDir) {
      await this.syncOutputMirror();
    }
  }

  private async scanDir(
    source: MarkdownSourceEntry,
    dirPath: string,
    next: Map<string, MarkdownCacheEntry>,
    errors: string[],
  ): Promise<void> {
    let entries: fsSync.Dirent[];
    try {
      entries = await fs.readdir(dirPath, { withFileTypes: true });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      errors.push(`${dirPath}: ${msg}`);
      return;
    }

    for (const ent of entries) {
      const abs = path.join(dirPath, ent.name);
      if (ent.isDirectory()) {
        if (IGNORED_DIR_NAMES.has(ent.name) || ent.name.startsWith(".")) continue;
        if (this.config.outputDir && path.normalize(abs) === path.normalize(this.config.outputDir)) continue;
        await this.scanDir(source, abs, next, errors);
        continue;
      }
      if (!ent.isFile()) continue;
      if (!isMarkdownFile(ent.name)) continue;
      if (ent.name.startsWith(".")) continue;
      try {
        const doc = await this.loadFile(source, abs);
        if (doc) next.set(doc.slug, doc);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        errors.push(`${abs}: ${msg}`);
        console.error(`[markdown] Error cargando ${abs}:`, error);
      }
    }
  }

  private async loadFile(source: MarkdownSourceEntry, absolutePath: string): Promise<MarkdownCacheEntry | null> {
    const normalizedAbs = path.normalize(absolutePath);
    const sourceRoot = source.kind === "dir" ? source.absolutePath : path.dirname(source.absolutePath);
    if (!isWithinRoot(sourceRoot, normalizedAbs)) {
      console.warn(`[markdown] Ruta fuera de root ignorada: ${normalizedAbs}`);
      return null;
    }

    const lst = await fs.lstat(normalizedAbs);
    if (lst.isSymbolicLink()) {
      const real = await fs.realpath(normalizedAbs).catch(() => null);
      const realRoot = await fs.realpath(sourceRoot).catch(() => sourceRoot);
      if (!real || !isWithinRoot(realRoot, real)) {
        console.warn(`[markdown] Symlink fuera de root ignorado: ${normalizedAbs}`);
        return null;
      }
      // Allow symlink only when it resolves inside root.
    }
    if (!lst.isFile() && !lst.isSymbolicLink()) return null;
    if (lst.size > this.config.maxFileBytes) {
      console.warn(`[markdown] Archivo excede tamaño máximo (${lst.size} bytes), ignorado: ${normalizedAbs}`);
      return null;
    }

    const raw = await fs.readFile(normalizedAbs, "utf8");
    const relativePath = source.kind === "dir"
      ? normalizeRelativePath(path.relative(source.absolutePath, normalizedAbs))
      : normalizeRelativePath(path.basename(normalizedAbs));
    const slugBase = source.kind === "dir"
      ? slugFromRelativePath(`${source.label}/${relativePath}`)
      : slugFromRelativePath(path.basename(normalizedAbs, path.extname(normalizedAbs)));
    if (!slugBase) return null;

    const stat = await fs.stat(normalizedAbs);
    const doc = renderMarkdownDocument({
      relativePath: source.kind === "dir" ? `${source.label}/${relativePath}` : path.basename(normalizedAbs),
      source: source.label,
      raw,
      updatedAt: stat.mtime,
      sizeBytes: stat.size,
    });
    // Override slug to our source-aware slug.
    const finalDoc: MarkdownCacheEntry = {
      ...doc,
      slug: slugBase,
      hash: hashContent(raw),
      mtimeMs: stat.mtimeMs,
    };

    if (this.config.outputDir) {
      await this.writeMirror(finalDoc);
    }

    return finalDoc;
  }

  private outputPathForSlug(slug: string): string | null {
    if (!this.config.outputDir) return null;
    const safe = slug.split("/").filter((p) => p && p !== "." && p !== "..").join(path.sep);
    if (!safe) return null;
    const target = path.normalize(path.resolve(this.config.outputDir, `${safe}.html`));
    if (!isWithinRoot(this.config.outputDir, target)) return null;
    return target;
  }

  private async writeMirror(entry: MarkdownCacheEntry): Promise<void> {
    const out = this.outputPathForSlug(entry.slug);
    if (!out) return;
    await atomicWriteFile(out, entry.html);
  }

  private async removeMirror(slug: string): Promise<void> {
    const out = this.outputPathForSlug(slug);
    if (!out) return;
    await fs.rm(out, { force: true });
  }

  private async syncOutputMirror(): Promise<void> {
    // Reconcile: remove stale mirror files that no longer exist in cache.
    if (!this.config.outputDir) return;
    const outputDir = this.config.outputDir;
    try {
      await fs.mkdir(outputDir, { recursive: true });
    } catch {
      return;
    }
    const expected = new Set<string>();
    for (const entry of this.cache.values()) {
      const out = this.outputPathForSlug(entry.slug);
      if (out) expected.add(out);
    }
    await this.pruneMirrorDir(outputDir, expected);
  }

  private async pruneMirrorDir(dir: string, expected: Set<string>): Promise<void> {
    let entries: fsSync.Dirent[];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        await this.pruneMirrorDir(abs, expected);
        const remaining = await fs.readdir(abs).catch(() => ["x"]);
        if (remaining.length === 0) await fs.rmdir(abs).catch(() => undefined);
        continue;
      }
      if (!ent.isFile()) continue;
      if (!ent.name.toLowerCase().endsWith(".html")) continue;
      if (!expected.has(path.normalize(abs))) {
        await fs.rm(abs, { force: true }).catch(() => undefined);
      }
    }
  }

  isPathRelevant(absolutePath: string): boolean {
    const normalized = path.normalize(absolutePath);
    if (this.config.outputDir && isWithinRoot(this.config.outputDir, normalized)) return false;
    if (isIgnoredPath(normalized)) return false;
    return this.config.sourceEntries.some((source) => {
      if (source.kind === "file") return normalized === path.normalize(source.absolutePath);
      return isWithinRoot(source.absolutePath, normalized);
    });
  }

  async handleFsEvent(_eventType: string, absolutePath: string): Promise<void> {
    const normalized = path.normalize(absolutePath);
    if (!this.isPathRelevant(normalized)) return;

    try {
      const exists = fsSync.existsSync(normalized);
      if (!exists) {
        await this.removeByAbsolutePath(normalized);
        return;
      }
      const stat = await fs.lstat(normalized);
      if (stat.isDirectory()) {
        // Directory change: rescan to pick up renames/additions safely.
        await this.scanAll();
        return;
      }
      if (!stat.isFile() && !stat.isSymbolicLink()) return;
      if (!isMarkdownFile(normalized)) {
        // Could be a rename from .md to non-md.
        await this.removeByAbsolutePath(normalized);
        return;
      }
      const source = this.findSourceForPath(normalized);
      if (!source) return;
      const doc = await this.loadFile(source, normalized);
      if (doc) {
        this.cache.set(doc.slug, doc);
        this.lastScanAt = new Date();
        this.lastError = null;
      }
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : String(error);
      console.error(`[markdown] Error procesando cambio en ${normalized}:`, error);
    }
  }

  private findSourceForPath(absolutePath: string): MarkdownSourceEntry | null {
    const normalized = path.normalize(absolutePath);
    for (const source of this.config.sourceEntries) {
      if (source.kind === "file") {
        if (normalized === path.normalize(source.absolutePath)) return source;
      } else if (isWithinRoot(source.absolutePath, normalized)) {
        return source;
      }
    }
    return null;
  }

  private async removeByAbsolutePath(absolutePath: string): Promise<void> {
    const normalized = path.normalize(absolutePath);
    const source = this.findSourceForPath(normalized);
    let slug: string | null = null;
    if (source) {
      if (source.kind === "file") {
        slug = slugFromRelativePath(path.basename(normalized, path.extname(normalized)));
      } else {
        const relativePath = normalizeRelativePath(path.relative(source.absolutePath, normalized));
        slug = slugFromRelativePath(`${source.label}/${relativePath}`);
      }
    }
    if (slug && this.cache.has(slug)) {
      this.cache.delete(slug);
      await this.removeMirror(slug);
      this.lastScanAt = new Date();
      return;
    }
    // Fallback: remove any entry whose relative path matches.
    for (const [key, entry] of this.cache.entries()) {
      const candidate = source && source.kind === "dir"
        ? `${source.label}/${normalizeRelativePath(path.relative(source.absolutePath, normalized))}`.toLowerCase()
        : null;
      if (candidate && key === candidate) {
        this.cache.delete(key);
        await this.removeMirror(key);
      }
    }
    this.lastScanAt = new Date();
  }
}
