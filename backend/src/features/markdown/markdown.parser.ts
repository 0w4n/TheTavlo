import matter from "gray-matter";
import { Marked } from "marked";
import sanitizeHtml from "sanitize-html";
import path from "node:path";
import crypto from "node:crypto";
import type { MarkdownDocument, MarkdownFrontmatter } from "./markdown.types.js";

const markdown = new Marked({ gfm: true, breaks: false });

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    ...sanitizeHtml.defaults.allowedTags,
    "img", "h1", "h2", "h3", "h4", "h5", "h6", "pre", "code", "hr", "br",
    "table", "thead", "tbody", "tr", "th", "td", "details", "summary", "span",
    "del", "ins", "sup", "sub",
  ],
  allowedAttributes: {
    a: ["href", "name", "target", "rel", "title"],
    img: ["src", "alt", "title", "width", "height", "loading"],
    code: ["class"],
    pre: ["class"],
    span: ["class"],
    th: ["align"],
    td: ["align"],
    h1: ["id"], h2: ["id"], h3: ["id"], h4: ["id"], h5: ["id"], h6: ["id"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: {
    img: ["http", "https", "data"],
  },
  allowProtocolRelative: false,
  transformTags: {
    a: (tagName, attribs) => {
      const href = attribs.href ?? "";
      const isExternal = /^https?:\/\//i.test(href);
      return {
        tagName,
        attribs: {
          ...attribs,
          ...(isExternal ? { target: "_blank", rel: "noopener noreferrer" } : { rel: "noopener noreferrer" }),
        },
      };
    },
  },
};

export function slugFromRelativePath(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const withoutExt = normalized.replace(/\.md$/i, "");
  const parts = withoutExt
    .split("/")
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && p !== "." && p !== "..");
  return parts.join("/").toLowerCase();
}

export function normalizeRelativePath(relativePath: string): string {
  return relativePath.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+$/, "");
}

function asOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => (typeof v === "string" ? v.trim() : "")).filter(Boolean);
  }
  if (typeof value === "string") {
    return value.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

function asOptionalNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function extractTitle(frontmatter: MarkdownFrontmatter, body: string, fallback: string): string {
  const fmTitle = asOptionalString(frontmatter.title);
  if (fmTitle) return fmTitle;
  const match = body.match(/^#\s+(.+)$/m);
  if (match?.[1]) return match[1].trim();
  return fallback;
}

function extractSummary(frontmatter: MarkdownFrontmatter, body: string): string | undefined {
  const fm = asOptionalString(frontmatter.summary) ?? asOptionalString(frontmatter.description);
  if (fm) return fm;
  const plain = body
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>#-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return undefined;
  return plain.length > 180 ? `${plain.slice(0, 177).trimEnd()}...` : plain;
}

function sanitizeFrontmatter(data: Record<string, unknown>): MarkdownFrontmatter {
  const out: MarkdownFrontmatter = {};
  for (const [key, value] of Object.entries(data)) {
    if (key === "__proto__" || key === "prototype" || key === "constructor") continue;
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      value === null ||
      Array.isArray(value) ||
      (value && typeof value === "object")
    ) {
      // Keep JSON-safe-ish values only; arrays/objects are shallowly allowed.
      out[key] = value as unknown;
    }
  }
  return out;
}

export function hashContent(content: string): string {
  return crypto.createHash("sha256").update(content).digest("hex");
}

export function renderMarkdownDocument(params: {
  relativePath: string;
  source: string;
  raw: string;
  updatedAt: Date;
  sizeBytes: number;
}): MarkdownDocument {
  const { relativePath, source, raw, updatedAt, sizeBytes } = params;
  const normalizedPath = normalizeRelativePath(relativePath);
  const slug = slugFromRelativePath(normalizedPath);
  if (!slug) {
    throw new Error(`No se pudo derivar un slug válido para ${normalizedPath}`);
  }

  let parsed: matter.GrayMatterFile<string>;
  try {
    parsed = matter(raw);
  } catch {
    // Tolerant fallback: treat as plain markdown with no frontmatter.
    parsed = { content: raw, data: {}, orig: raw, language: "", matter: "", stringify: () => raw } as any;
  }

  const fm = sanitizeFrontmatter((parsed.data ?? {}) as Record<string, unknown>);
  const body = parsed.content ?? raw;
  const htmlRaw = markdown.parse(body, { async: false }) as string;
  const html = sanitizeHtml(htmlRaw, SANITIZE_OPTIONS);
  const fallbackTitle = path.posix.basename(normalizedPath, path.posix.extname(normalizedPath));

  return {
    slug,
    relativePath: normalizedPath,
    source,
    title: extractTitle(fm, body, fallbackTitle),
    summary: extractSummary(fm, body),
    tags: asStringArray(fm.tags),
    order: asOptionalNumber(fm.order),
    frontmatter: fm,
    updatedAt: updatedAt.toISOString(),
    sizeBytes,
    html,
  };
}
