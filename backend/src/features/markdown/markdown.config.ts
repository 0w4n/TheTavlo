import path from "node:path";
import fs from "node:fs";

export interface MarkdownSourceEntry {
  /** Absolute path to a directory or a single .md file. */
  absolutePath: string;
  /** Label used in metadata (relative-ish, stable). */
  label: string;
  kind: "dir" | "file";
}

export interface MarkdownConfig {
  sourceEntries: MarkdownSourceEntry[];
  outputDir: string | null;
  watch: boolean;
  debounceMs: number;
  maxFileBytes: number;
}

const DEFAULT_SOURCE_ENTRIES = [
  "docs",
  "client/docs",
  "clients/docs", // tolerate spec typo
  "backend/docs",
  "bakend/docs", // tolerate spec typo
  "DEVELOPERS.md",
];

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === "") return fallback;
  const v = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(v)) return true;
  if (["0", "false", "no", "off"].includes(v)) return false;
  return fallback;
}

function parseIntEnv(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

function splitEntries(raw: string | undefined): string[] {
  if (!raw || !raw.trim()) return DEFAULT_SOURCE_ENTRIES;
  return raw
    .split(/[,\n;]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function resolveExisting(entry: string, bases: string[]): string | null {
  if (path.isAbsolute(entry)) {
    return fs.existsSync(entry) ? path.normalize(entry) : null;
  }
  for (const base of bases) {
    const candidate = path.resolve(base, entry);
    if (fs.existsSync(candidate)) return path.normalize(candidate);
  }
  // Fallback: resolve against cwd even if missing (so status can report it).
  return null;
}

function resolveForOutput(entry: string, bases: string[]): string {
  if (path.isAbsolute(entry)) return path.normalize(entry);
  return path.normalize(path.resolve(bases[0]!, entry));
}

export function loadMarkdownConfig(env: NodeJS.ProcessEnv = process.env, cwd: string = process.cwd()): MarkdownConfig {
  const bases = [cwd, path.resolve(cwd, "..")];
  const configured = splitEntries(env.MARKDOWN_SOURCE_DIR);
  const sourceEntries: MarkdownSourceEntry[] = [];

  for (const entry of configured) {
    const absolutePath = resolveExisting(entry, bases);
    if (!absolutePath) {
      console.warn(`[markdown] Fuente no encontrada, se omite: ${entry}`);
      continue;
    }
    let stat: fs.Stats;
    try {
      stat = fs.statSync(absolutePath);
    } catch {
      console.warn(`[markdown] No se pudo leer la fuente, se omite: ${absolutePath}`);
      continue;
    }
    if (stat.isDirectory()) {
      sourceEntries.push({ absolutePath, label: path.basename(absolutePath), kind: "dir" });
    } else if (stat.isFile() && absolutePath.toLowerCase().endsWith(".md")) {
      sourceEntries.push({ absolutePath, label: path.basename(absolutePath), kind: "file" });
    } else {
      console.warn(`[markdown] Fuente ignorada (no es dir ni .md): ${absolutePath}`);
    }
  }

  const outputRaw = env.MARKDOWN_HTML_OUTPUT_DIR?.trim();
  const outputDir = outputRaw ? resolveForOutput(outputRaw, bases) : null;

  return {
    sourceEntries,
    outputDir,
    watch: parseBool(env.MARKDOWN_WATCH, true),
    debounceMs: parseIntEnv(env.MARKDOWN_WATCH_DEBOUNCE_MS, 150),
    maxFileBytes: parseIntEnv(env.MARKDOWN_MAX_FILE_BYTES, 512 * 1024),
  };
}

export function isWithinRoot(root: string, candidate: string): boolean {
  const rel = path.relative(root, candidate);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}
