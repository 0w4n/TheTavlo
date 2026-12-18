import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { renderMarkdownDocument, slugFromRelativePath } from "./markdown.parser.js";
import { MarkdownContentService } from "./markdown.service.js";
import type { MarkdownConfig } from "./markdown.config.js";

async function makeTempDir(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), "thetavlo-markdown-"));
}

function configFor(sourceDir: string, extra: Partial<MarkdownConfig> = {}): MarkdownConfig {
  return {
    sourceEntries: [{ absolutePath: sourceDir, label: path.basename(sourceDir), kind: "dir" }],
    outputDir: null,
    watch: false,
    debounceMs: 10,
    maxFileBytes: 512 * 1024,
    ...extra,
  };
}

test("slugFromRelativePath normaliza ruta y quita extension", () => {
  assert.equal(slugFromRelativePath("docs/en_uk/Guide.md"), "docs/en_uk/guide");
  assert.equal(slugFromRelativePath("README.MD"), "readme");
  assert.equal(slugFromRelativePath("a\\b\\c.md"), "a/b/c");
});

test("renderMarkdownDocument parsea frontmatter, GFM y sanitiza HTML peligroso", () => {
  const raw = `---
title: Hola Mundo
summary: Resumen
tags: [a, b]
order: 2
---

# Titulo ignorado

| A | B |
| - | - |
| 1 | 2 |

- [x] Hecho

<script>alert('xss')</script>
<img src=x onerror=alert(1)>
[ok](javascript:alert(1))
[ext](https://example.com)
`;
  const doc = renderMarkdownDocument({
    relativePath: "docs/hola.md",
    source: "docs",
    raw,
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    sizeBytes: raw.length,
  });

  assert.equal(doc.slug, "docs/hola");
  assert.equal(doc.title, "Hola Mundo");
  assert.equal(doc.summary, "Resumen");
  assert.deepEqual(doc.tags, ["a", "b"]);
  assert.equal(doc.order, 2);
  assert.match(doc.html, /<table>/);
  assert.match(doc.html, /Hecho/);
  assert.doesNotMatch(doc.html, /<script/i);
  assert.doesNotMatch(doc.html, /onerror/i);
  assert.doesNotMatch(doc.html, /javascript:/i);
  assert.match(doc.html, /href="https:\/\/example.com"/);
  assert.match(doc.html, /rel="noopener noreferrer"/);
});

test("MarkdownContentService escanea, actualiza, elimina y resuelve por slug", async () => {
  const dir = await makeTempDir();
  try {
    await fs.mkdir(path.join(dir, "guides"), { recursive: true });
    await fs.writeFile(path.join(dir, "DEVELOPERS.md"), "# Devs\n\nHola", "utf8");
    await fs.writeFile(path.join(dir, "guides", "intro.md"), "---\ntitle: Intro\n---\n\nContenido", "utf8");

    const service = new MarkdownContentService(configFor(dir));
    await service.init();

    const list = service.list();
    assert.equal(list.length, 2);
    const dev = service.getBySlug(`${path.basename(dir)}/developers`);
    assert.ok(dev);
    assert.match(dev!.html, /Hola/);

    // update
    await fs.writeFile(path.join(dir, "DEVELOPERS.md"), "# Devs\n\nActualizado", "utf8");
    await service.handleFsEvent("change", path.join(dir, "DEVELOPERS.md"));
    const updated = service.getBySlug(`${path.basename(dir)}/developers`);
    assert.match(updated!.html, /Actualizado/);

    // delete
    await fs.rm(path.join(dir, "guides", "intro.md"));
    await service.handleFsEvent("rename", path.join(dir, "guides", "intro.md"));
    assert.equal(service.getBySlug(`${path.basename(dir)}/guides/intro`), null);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("MarkdownContentService ignora symlink que escapa del root", async () => {
  const root = await makeTempDir();
  const outside = await makeTempDir();
  try {
    await fs.writeFile(path.join(outside, "secret.md"), "# Secret", "utf8");
    await fs.writeFile(path.join(root, "ok.md"), "# OK", "utf8");
    await fs.symlink(path.join(outside, "secret.md"), path.join(root, "leak.md"));

    const service = new MarkdownContentService(configFor(root));
    await service.init();
    const slugs = service.list().map((d) => d.slug);
    assert.ok(slugs.includes(`${path.basename(root)}/ok`));
    assert.ok(!slugs.some((s) => s.endsWith("/leak")));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
    await fs.rm(outside, { recursive: true, force: true });
  }
});

test("MarkdownContentService omite fuente faltante sin lanzar", async () => {
  const service = new MarkdownContentService({
    sourceEntries: [{ absolutePath: "/no/existe/markdown", label: "missing", kind: "dir" }],
    outputDir: null,
    watch: false,
    debounceMs: 10,
    maxFileBytes: 1024,
  });
  await service.init();
  assert.equal(service.list().length, 0);
  assert.equal(service.getStatus().ready, true);
});
