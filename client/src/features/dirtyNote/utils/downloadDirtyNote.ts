import type { DirtyNote } from "#features/dirtyNote/domain/DirtyNote.entity";
import { DirtyNoteRules } from "#features/dirtyNote/domain/DirtyNote.rules";
import { marked, type Token, type Tokens } from "marked";
import { downloadBlob } from "./downloadFile";

/** Lo mínimo que necesita un export: se exporta el borrador en pantalla, no lo último guardado. */
export type ExportableDirtyNote = Pick<DirtyNote, "title" | "content">;

export class DirtyNoteExportError extends Error {
  constructor(public readonly reason: "empty" | "too-long") {
    super(
      reason === "empty"
        ? "La DirtyNote está vacía: no hay nada que exportar."
        : "La DirtyNote es demasiado larga para exportarla a PDF.",
    );
    this.name = "DirtyNoteExportError";
  }
}

// ─── .md ─────────────────────────────────────────────────────────────────────

/** Descarga el Markdown tal cual, en `{título}.md`. */
export function downloadDirtyNoteAsMarkdown(dirtyNote: ExportableDirtyNote): void {
  if (!DirtyNoteRules.isExportable(dirtyNote.content)) {
    throw new DirtyNoteExportError("empty");
  }

  const blob = new Blob([dirtyNote.content], {
    type: "text/markdown;charset=utf-8",
  });
  downloadBlob(blob, DirtyNoteRules.buildFileName(dirtyNote.title, "md"));
}

// ─── .pdf ────────────────────────────────────────────────────────────────────

const A4_WIDTH_MM = 210;
const PAGE_MARGIN_MM = 15;
const MM_PER_INCH = 25.4;

// Conservado por compatibilidad de API/pruebas. La implementación anterior
// rasterizaba el documento en un canvas y necesitaba limitar la escala para no
// superar los topes del navegador. El export actual usa jsPDF nativo (texto
// vectorial), pero mantenemos la utilidad pura.
const PREFERRED_SCALE = 2;
const MIN_SCALE = 0.75;
const MAX_CANVAS_SIDE_PX = 16_000;
const MAX_CANVAS_AREA_PX = 16_000_000;

/**
 * Escala con la que dibujar un contenido de `widthPx × heightPx` sin superar
 * los límites de canvas. `null` si haría falta una escala tan baja que el
 * texto quedaría ilegible.
 */
export function computePdfScale(widthPx: number, heightPx: number): number | null {
  if (widthPx <= 0 || heightPx <= 0) return PREFERRED_SCALE;

  const byArea = Math.sqrt(MAX_CANVAS_AREA_PX / (widthPx * heightPx));
  const bySide = MAX_CANVAS_SIDE_PX / Math.max(widthPx, heightPx);
  const scale = Math.min(PREFERRED_SCALE, byArea, bySide);

  return scale >= MIN_SCALE ? Math.floor(scale * 100) / 100 : null;
}

type JsPdfDoc = import("jspdf").jsPDF;

type InlineStyle = {
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  link?: string;
};

type InlineSegment = {
  text: string;
  style: InlineStyle;
};

const PAGE_HEIGHT_MM = 297;
const CONTENT_WIDTH_MM = A4_WIDTH_MM - PAGE_MARGIN_MM * 2;
const CONTENT_BOTTOM_MM = PAGE_HEIGHT_MM - PAGE_MARGIN_MM;
const LINE_HEIGHT_FACTOR = 1.4;
const BODY_FONT_SIZE_PT = 12;
const BODY_TEXT_RGB = [26, 26, 26] as const;
const MUTED_TEXT_RGB = [75, 85, 99] as const;
const LINK_RGB = [29, 78, 216] as const;
const RULE_RGB = [212, 212, 216] as const;
const CODE_BG_RGB = [244, 244, 245] as const;
const QUOTE_BORDER_RGB = [199, 199, 204] as const;

function ptToMm(pt: number): number {
  return (pt * MM_PER_INCH) / 72;
}

function ensureSpace(doc: JsPdfDoc, y: number, neededMm: number): number {
  if (y + neededMm > CONTENT_BOTTOM_MM) {
    doc.addPage();
    return PAGE_MARGIN_MM;
  }
  return y;
}

function setTextStyle(doc: JsPdfDoc, style: InlineStyle, fontSizePt: number): void {
  if (style.code) {
    doc.setFont("courier", style.bold ? "bold" : "normal");
  } else if (style.bold && style.italic) {
    doc.setFont("helvetica", "bolditalic");
  } else if (style.bold) {
    doc.setFont("helvetica", "bold");
  } else if (style.italic) {
    doc.setFont("helvetica", "italic");
  } else {
    doc.setFont("helvetica", "normal");
  }
  doc.setFontSize(style.code ? Math.max(9, fontSizePt - 1) : fontSizePt);
  if (style.link) doc.setTextColor(...LINK_RGB);
  else doc.setTextColor(...BODY_TEXT_RGB);
}

function flattenInline(tokens: Token[] | undefined, style: InlineStyle = {}): InlineSegment[] {
  if (!tokens) return [];
  const out: InlineSegment[] = [];
  for (const token of tokens) {
    switch (token.type) {
      case "text": {
        const t = token as Tokens.Text;
        if (t.tokens && t.tokens.length > 0) out.push(...flattenInline(t.tokens, style));
        else if (t.text) out.push({ text: t.text, style });
        break;
      }
      case "strong": {
        const t = token as Tokens.Strong;
        out.push(...flattenInline(t.tokens, { ...style, bold: true }));
        break;
      }
      case "em": {
        const t = token as Tokens.Em;
        out.push(...flattenInline(t.tokens, { ...style, italic: true }));
        break;
      }
      case "codespan": {
        const t = token as Tokens.Codespan;
        out.push({ text: t.text, style: { ...style, code: true } });
        break;
      }
      case "link": {
        const t = token as Tokens.Link;
        out.push(...flattenInline(t.tokens, { ...style, link: t.href }));
        break;
      }
      case "del": {
        const t = token as Tokens.Del;
        // jsPDF no tiene tachado inline simple; renderizamos el texto plano.
        out.push(...flattenInline(t.tokens, style));
        break;
      }
      case "br":
        out.push({ text: "\n", style });
        break;
      case "escape": {
        const t = token as Tokens.Escape;
        out.push({ text: t.text, style });
        break;
      }
      default: {
        // Fallback: usar texto crudo si existe.
        const raw = (token as { text?: string; raw?: string }).text ?? (token as { raw?: string }).raw ?? "";
        if (raw) out.push({ text: raw, style });
      }
    }
  }
  return out;
}

type WordChunk = { text: string; style: InlineStyle; breakAfter?: boolean };

function splitSegmentsToWords(segments: InlineSegment[]): WordChunk[] {
  const words: WordChunk[] = [];
  for (const seg of segments) {
    const parts = seg.text.split(/(\s+)/);
    for (const part of parts) {
      if (part === "") continue;
      if (part === "\n") {
        words.push({ text: "", style: seg.style, breakAfter: true });
        continue;
      }
      if (/^\s+$/.test(part)) {
        words.push({ text: " ", style: seg.style });
      } else {
        words.push({ text: part, style: seg.style });
      }
    }
  }
  return words;
}

function drawInlineSegments(
  doc: JsPdfDoc,
  segments: InlineSegment[],
  x: number,
  y: number,
  maxWidthMm: number,
  fontSizePt: number,
  lineHeightMm: number,
): number {
  const words = splitSegmentsToWords(segments);
  let cursorX = x;
  let cursorY = y;
  let lineHasContent = false;

  const newLine = () => {
    cursorX = x;
    cursorY += lineHeightMm;
    lineHasContent = false;
  };

  for (const word of words) {
    if (word.breakAfter) {
      newLine();
      continue;
    }
    if (word.text === " " && !lineHasContent) continue;

    setTextStyle(doc, word.style, fontSizePt);
    const text = word.text;
    const textWidth = doc.getTextWidth(text);

    if (lineHasContent && cursorX + textWidth > x + maxWidthMm && text !== " ") {
      newLine();
      if (text === " ") continue;
    }

    // Si una palabra sola no cabe, la partimos por caracteres.
    if (!lineHasContent && textWidth > maxWidthMm && text.trim() !== "") {
      let remaining = text;
      while (remaining.length > 0) {
        setTextStyle(doc, word.style, fontSizePt);
        let take = remaining.length;
        while (take > 1 && doc.getTextWidth(remaining.slice(0, take)) > maxWidthMm) take--;
        const chunk = remaining.slice(0, take);
        remaining = remaining.slice(take);
        cursorY = ensureSpace(doc, cursorY, lineHeightMm);
        setTextStyle(doc, word.style, fontSizePt);
        doc.text(chunk, cursorX, cursorY);
        if (word.style.link) {
          const w = doc.getTextWidth(chunk);
          doc.setDrawColor(...LINK_RGB);
          doc.setLineWidth(0.2);
          doc.line(cursorX, cursorY + 0.6, cursorX + w, cursorY + 0.6);
          doc.link(cursorX, cursorY - lineHeightMm + 1, w, lineHeightMm, { url: word.style.link });
        }
        if (remaining.length > 0) {
          cursorX = x;
          cursorY += lineHeightMm;
          lineHasContent = false;
        } else {
          cursorX = x + doc.getTextWidth(chunk);
          lineHasContent = true;
        }
      }
      continue;
    }

    cursorY = ensureSpace(doc, cursorY, lineHeightMm);
    setTextStyle(doc, word.style, fontSizePt);
    doc.text(text, cursorX, cursorY);
    if (word.style.link && text.trim() !== "") {
      const w = doc.getTextWidth(text);
      doc.setDrawColor(...LINK_RGB);
      doc.setLineWidth(0.2);
      doc.line(cursorX, cursorY + 0.6, cursorX + w, cursorY + 0.6);
      doc.link(cursorX, cursorY - lineHeightMm + 1, w, lineHeightMm, { url: word.style.link });
    }
    cursorX += textWidth;
    if (text.trim() !== "") lineHasContent = true;
  }

  return lineHasContent ? cursorY + lineHeightMm : cursorY;
}

function getHeadingSize(depth: number): number {
  switch (depth) {
    case 1: return 22;
    case 2: return 17;
    case 3: return 14;
    default: return 12;
  }
}

function renderParagraph(
  doc: JsPdfDoc,
  tokens: Token[] | undefined,
  x: number,
  y: number,
  maxWidthMm: number,
  opts?: { fontSizePt?: number; color?: readonly [number, number, number]; italic?: boolean; indentMm?: number },
): number {
  const fontSizePt = opts?.fontSizePt ?? BODY_FONT_SIZE_PT;
  const indent = opts?.indentMm ?? 0;
  const segments = flattenInline(tokens);
  if (opts?.italic) {
    for (const s of segments) s.style.italic = true;
  }
  const lineHeightMm = ptToMm(fontSizePt) * LINE_HEIGHT_FACTOR;
  y = ensureSpace(doc, y, lineHeightMm);
  if (opts?.color) doc.setTextColor(...opts.color);
  return drawInlineSegments(doc, segments.length ? segments : [{ text: "", style: {} }], x + indent, y, maxWidthMm - indent, fontSizePt, lineHeightMm);
}

function renderHeading(doc: JsPdfDoc, token: Tokens.Heading, y: number): number {
  const size = getHeadingSize(token.depth);
  const lineHeightMm = ptToMm(size) * 1.25;
  y = ensureSpace(doc, y, lineHeightMm + 4);
  // regla sutil para h1/h2 como en el estilo anterior
  const segments = flattenInline(token.tokens);
  for (const s of segments) s.style.bold = true;
  y = drawInlineSegments(doc, segments, PAGE_MARGIN_MM, y, CONTENT_WIDTH_MM, size, lineHeightMm);
  if (token.depth <= 2) {
    y = ensureSpace(doc, y, 2);
    doc.setDrawColor(...RULE_RGB);
    doc.setLineWidth(token.depth === 1 ? 0.5 : 0.3);
    doc.line(PAGE_MARGIN_MM, y - 1.5, PAGE_MARGIN_MM + CONTENT_WIDTH_MM, y - 1.5);
    y += 1.5;
  }
  return y + 1.5;
}

function renderCodeBlock(doc: JsPdfDoc, token: Tokens.Code, y: number): number {
  const fontSizePt = 10;
  const lineHeightMm = ptToMm(fontSizePt) * 1.5;
  const paddingMm = 2.5;
  doc.setFont("courier", "normal");
  doc.setFontSize(fontSizePt);
  const lines: string[] = [];
  for (const rawLine of token.text.replace(/\n$/, "").split("\n")) {
    const wrapped = doc.splitTextToSize(rawLine || " ", CONTENT_WIDTH_MM - paddingMm * 2) as string[];
    lines.push(...wrapped);
  }
  const blockHeight = lines.length * lineHeightMm + paddingMm * 2;
  y = ensureSpace(doc, y, Math.min(blockHeight, lineHeightMm + paddingMm * 2));
  // Si el bloque no cabe entero, lo dibujamos por trozos con fondo por página.
  let i = 0;
  while (i < lines.length) {
    y = ensureSpace(doc, y, lineHeightMm + paddingMm * 2);
    const available = CONTENT_BOTTOM_MM - y - paddingMm * 2;
    const maxLines = Math.max(1, Math.floor(available / lineHeightMm));
    const chunk = lines.slice(i, i + maxLines);
    const chunkHeight = chunk.length * lineHeightMm + paddingMm * 2;
    doc.setFillColor(...CODE_BG_RGB);
    doc.rect(PAGE_MARGIN_MM, y - lineHeightMm + 1.5, CONTENT_WIDTH_MM, chunkHeight, "F");
    doc.setTextColor(...BODY_TEXT_RGB);
    doc.setFont("courier", "normal");
    doc.setFontSize(fontSizePt);
    let ly = y + paddingMm - 0.5;
    for (const line of chunk) {
      doc.text(line, PAGE_MARGIN_MM + paddingMm, ly);
      ly += lineHeightMm;
    }
    y += chunkHeight + 1.5;
    i += chunk.length;
  }
  return y + 1;
}

function renderBlockquote(doc: JsPdfDoc, token: Tokens.Blockquote, y: number): number {
  const indent = 5;
  const barX = PAGE_MARGIN_MM + 1.5;
  const textX = PAGE_MARGIN_MM + indent;
  const maxWidth = CONTENT_WIDTH_MM - indent;
  const startY = y;
  for (const child of token.tokens) {
    y = renderBlockToken(doc, child, y, { x: textX, maxWidthMm: maxWidth, muted: true });
  }
  doc.setDrawColor(...QUOTE_BORDER_RGB);
  doc.setLineWidth(1);
  const endY = Math.min(y - 1, CONTENT_BOTTOM_MM);
  if (endY > startY - 1) doc.line(barX, startY - 3, barX, endY);
  return y + 1;
}

function renderList(doc: JsPdfDoc, token: Tokens.List, y: number, depth = 0): number {
  const indent = 6 + depth * 5;
  const markerX = PAGE_MARGIN_MM + indent - 3.5;
  const textX = PAGE_MARGIN_MM + indent;
  const maxWidth = CONTENT_WIDTH_MM - indent;
  let index = typeof token.start === "number" ? token.start : 1;

  for (const item of token.items) {
    const marker = token.ordered ? `${index}.` : "•";
    index++;

    // Renderizar el primer bloque del item junto al marcador.
    const itemTokens = [...item.tokens];
    if (itemTokens.length === 0) {
      y = ensureSpace(doc, y, ptToMm(BODY_FONT_SIZE_PT) * LINE_HEIGHT_FACTOR);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(BODY_FONT_SIZE_PT);
      doc.setTextColor(...BODY_TEXT_RGB);
      doc.text(marker, markerX, y);
      y += ptToMm(BODY_FONT_SIZE_PT) * LINE_HEIGHT_FACTOR;
      continue;
    }

    // Primer token: inline paragraph/text
    const first = itemTokens[0];
    if (first.type === "text" || first.type === "paragraph") {
      const t = first as Tokens.Text | Tokens.Paragraph;
      const inlineTokens = (t as Tokens.Text).tokens ?? [{ type: "text", raw: t.raw, text: t.text } as unknown as Token];
      const lineHeightMm = ptToMm(BODY_FONT_SIZE_PT) * LINE_HEIGHT_FACTOR;
      y = ensureSpace(doc, y, lineHeightMm);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(BODY_FONT_SIZE_PT);
      doc.setTextColor(...BODY_TEXT_RGB);
      doc.text(marker, markerX, y);
      y = drawInlineSegments(doc, flattenInline(inlineTokens as Token[]), textX, y, maxWidth, BODY_FONT_SIZE_PT, lineHeightMm);
      itemTokens.shift();
    } else {
      y = ensureSpace(doc, y, ptToMm(BODY_FONT_SIZE_PT) * LINE_HEIGHT_FACTOR);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(BODY_FONT_SIZE_PT);
      doc.setTextColor(...BODY_TEXT_RGB);
      doc.text(marker, markerX, y);
      y += ptToMm(BODY_FONT_SIZE_PT) * LINE_HEIGHT_FACTOR;
    }

    for (const sub of itemTokens) {
      if (sub.type === "list") {
        y = renderList(doc, sub as Tokens.List, y, depth + 1);
      } else {
        y = renderBlockToken(doc, sub, y, { x: textX, maxWidthMm: maxWidth });
      }
    }
  }
  return y + 0.5;
}

function renderTable(doc: JsPdfDoc, token: Tokens.Table, y: number): number {
  const colCount = token.header.length || 1;
  const colWidth = CONTENT_WIDTH_MM / colCount;
  const cellPadding = 1.5;
  const fontSizePt = 10;
  const lineHeightMm = ptToMm(fontSizePt) * 1.4;

  const drawRow = (cells: Tokens.TableCell[], isHeader: boolean) => {
    doc.setFont("helvetica", isHeader ? "bold" : "normal");
    doc.setFontSize(fontSizePt);
    const cellLines = cells.map((cell) => {
      const text = flattenInline(cell.tokens).map((s) => s.text).join("");
      return (doc.splitTextToSize(text || " ", colWidth - cellPadding * 2) as string[]);
    });
    const maxLines = Math.max(1, ...cellLines.map((l) => l.length));
    const rowHeight = maxLines * lineHeightMm + cellPadding * 2;
    y = ensureSpace(doc, y, rowHeight);

    // Si al saltar de página quedamos al inicio, está bien.
    if (isHeader) {
      doc.setFillColor(...CODE_BG_RGB);
      doc.rect(PAGE_MARGIN_MM, y - lineHeightMm + 1, CONTENT_WIDTH_MM, rowHeight, "F");
    }
    doc.setDrawColor(...RULE_RGB);
    doc.setLineWidth(0.2);
    doc.rect(PAGE_MARGIN_MM, y - lineHeightMm + 1, CONTENT_WIDTH_MM, rowHeight);
    for (let c = 1; c < colCount; c++) {
      const cx = PAGE_MARGIN_MM + c * colWidth;
      doc.line(cx, y - lineHeightMm + 1, cx, y - lineHeightMm + 1 + rowHeight);
    }

    doc.setTextColor(...BODY_TEXT_RGB);
    cellLines.forEach((lines, idx) => {
      const cx = PAGE_MARGIN_MM + idx * colWidth + cellPadding;
      let ly = y + cellPadding - 0.5;
      for (const line of lines) {
        doc.text(line, cx, ly);
        ly += lineHeightMm;
      }
    });
    y += rowHeight;
  };

  drawRow(token.header, true);
  for (const row of token.rows) drawRow(row, false);
  return y + 2;
}

function renderBlockToken(
  doc: JsPdfDoc,
  token: Token,
  y: number,
  ctx?: { x?: number; maxWidthMm?: number; muted?: boolean },
): number {
  const x = ctx?.x ?? PAGE_MARGIN_MM;
  const maxWidthMm = ctx?.maxWidthMm ?? CONTENT_WIDTH_MM;

  switch (token.type) {
    case "heading":
      return renderHeading(doc, token as Tokens.Heading, y);
    case "paragraph":
      return renderParagraph(doc, (token as Tokens.Paragraph).tokens, x, y, maxWidthMm, ctx?.muted ? { color: MUTED_TEXT_RGB } : undefined) + 1.5;
    case "text": {
      const t = token as Tokens.Text;
      const inline = t.tokens ?? [{ type: "text", raw: t.raw, text: t.text } as unknown as Token];
      return renderParagraph(doc, inline as Token[], x, y, maxWidthMm, ctx?.muted ? { color: MUTED_TEXT_RGB } : undefined) + 1.5;
    }
    case "code":
      return renderCodeBlock(doc, token as Tokens.Code, y);
    case "blockquote":
      return renderBlockquote(doc, token as Tokens.Blockquote, y);
    case "list":
      return renderList(doc, token as Tokens.List, y);
    case "table":
      return renderTable(doc, token as Tokens.Table, y);
    case "hr":
      y = ensureSpace(doc, y, 4);
      doc.setDrawColor(...RULE_RGB);
      doc.setLineWidth(0.3);
      doc.line(x, y, x + maxWidthMm, y);
      return y + 4;
    case "space":
      return y + 1;
    case "html": {
      // HTML crudo: extraemos texto visible de forma conservadora.
      const raw = (token as Tokens.HTML).text || (token as Tokens.HTML).raw || "";
      const text = raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (!text) return y;
      return renderParagraph(doc, [{ type: "text", raw: text, text } as unknown as Token], x, y, maxWidthMm) + 1.5;
    }
    default:
      return y;
  }
}

/**
 * Descarga el contenido RENDERIZADO (no el Markdown crudo) en `{título}.pdf`.
 *
 * Usa `jsPDF` (cargado con `import()` dinámico) para generar un PDF de texto
 * vectorial (seleccionable) a partir de los tokens de Markdown. Esto evita
 * el rasterizado pesado del enfoque anterior y mantiene la exportación
 * fuera del bundle inicial.
 */
export async function downloadDirtyNoteAsPdf(
  dirtyNote: ExportableDirtyNote,
): Promise<void> {
  if (!DirtyNoteRules.isExportable(dirtyNote.content)) {
    throw new DirtyNoteExportError("empty");
  }

  const fileName = DirtyNoteRules.buildFileName(dirtyNote.title, "pdf");
  const tokens = marked.lexer(dirtyNote.content, { gfm: true, breaks: false });

  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });

  doc.setProperties({ title: dirtyNote.title || "Nota" });

  let y = PAGE_MARGIN_MM;
  for (const token of tokens) {
    y = renderBlockToken(doc, token, y);
    if (y > CONTENT_BOTTOM_MM) {
      // Seguridad: si un renderer devolvió y fuera de página sin cortar.
      doc.addPage();
      y = PAGE_MARGIN_MM;
    }
  }

  doc.save(fileName);
}
