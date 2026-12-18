import fs from "node:fs";
import fsSync from "node:fs";
import path from "node:path";
import type { MarkdownConfig } from "./markdown.config.js";
import type { MarkdownContentService } from "./markdown.service.js";

export class MarkdownWatcher {
  private readonly watchers = new Map<string, fs.FSWatcher>();
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private closed = false;

  constructor(
    private readonly config: MarkdownConfig,
    private readonly service: MarkdownContentService,
  ) {}

  start(): void {
    if (!this.config.watch) return;
    for (const source of this.config.sourceEntries) {
      try {
        if (source.kind === "file") {
          this.watchPath(path.dirname(source.absolutePath));
        } else {
          this.watchDirRecursive(source.absolutePath);
        }
      } catch (error) {
        console.error(`[markdown] No se pudo observar ${source.absolutePath}:`, error);
      }
    }
    this.service.setWatching(true);
    console.log(`[markdown] Watcher activo para ${this.watchers.size} directorio(s).`);
  }

  private watchDirRecursive(dir: string): void {
    this.watchPath(dir);
    let entries: fsSync.Dirent[] = [];
    try {
      entries = fsSync.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      if (ent.name.startsWith(".") || ent.name === "node_modules" || ent.name === "dist" || ent.name === "build") continue;
      const abs = path.join(dir, ent.name);
      if (this.config.outputDir && path.normalize(abs) === path.normalize(this.config.outputDir)) continue;
      this.watchDirRecursive(abs);
    }
  }

  private watchPath(dir: string): void {
    const normalized = path.normalize(dir);
    if (this.watchers.has(normalized)) return;
    try {
      const watcher = fs.watch(normalized, { persistent: false }, (eventType, filename) => {
        if (this.closed) return;
        const name = filename ? filename.toString() : "";
        const target = name ? path.join(normalized, name) : normalized;
        this.schedule(eventType, target);
        // If a new directory was created, start watching it.
        if (name) {
          const abs = path.join(normalized, name);
          try {
            if (fsSync.existsSync(abs) && fsSync.statSync(abs).isDirectory()) {
              this.watchDirRecursive(abs);
            }
          } catch {
            // ignore
          }
        }
      });
      watcher.on("error", (error) => {
        console.error(`[markdown] Error en watcher ${normalized}:`, error);
      });
      this.watchers.set(normalized, watcher);
    } catch (error) {
      console.error(`[markdown] fs.watch falló para ${normalized}:`, error);
    }
  }

  private schedule(eventType: string, absolutePath: string): void {
    if (this.closed) return;
    const normalized = path.normalize(absolutePath);
    if (!this.service.isPathRelevant(normalized) && !fsSync.existsSync(normalized)) {
      // Still may be relevant for deletions; let service decide cheaply.
    }
    const key = `${eventType}:${normalized}`;
    const existing = this.timers.get(key);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      this.timers.delete(key);
      void this.service.handleFsEvent(eventType, normalized).catch((error) => {
        console.error(`[markdown] Error manejando evento ${eventType} para ${normalized}:`, error);
      });
    }, this.config.debounceMs);
    this.timers.set(key, timer);
  }

  async close(): Promise<void> {
    this.closed = true;
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    for (const watcher of this.watchers.values()) {
      try { watcher.close(); } catch { /* ignore */ }
    }
    this.watchers.clear();
    this.service.setWatching(false);
  }
}
