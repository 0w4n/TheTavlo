/**
 * Entidad y validadores de plantillas de panel — TypeScript puro, SIN zod.
 * Los `parse*` lanzan `Error` con un mensaje claro si la respuesta del
 * servidor no tiene la forma esperada (los repositorios lo traducen a AppErr).
 */

export const TEMPLATE_NAME_MAX = 50;
export const TEMPLATE_CATEGORY_MAX = 40;
export const TEMPLATE_DESCRIPTION_MAX = 200;
export const DEFAULT_TEMPLATE_CATEGORY = "General";

export interface PanelTemplateWidget {
  id: string;
  type: string;
  layout: Record<string, unknown>;
  config: Record<string, unknown>;
  locked: boolean;
}

export interface PanelTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  color: number;
  icon: string;
  widgets: PanelTemplateWidget[];
  createdAt: string;
  updatedAt: string;
}

export interface ConvertPanelToTemplateDTO {
  panelId: string;
  name: string;
  category: string;
  description: string;
}

export interface CreatePanelFromTemplateDTO {
  templateId: string;
  /** Id del panel bajo el que se crea el nuevo (el panel actual). */
  parentId: string;
  /** Si se omite, el panel hereda el nombre de la plantilla. */
  name?: string;
}

export interface CreatePanelFromTemplateResult {
  panelId: string;
  widgetIds: string[];
}

// ─── Type guards ──────────────────────────────────────────────────────────

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fail(message: string): never {
  throw new Error(message);
}

function parseWidget(raw: unknown, index: number): PanelTemplateWidget {
  if (!isRecord(raw)) fail(`Widget ${index} de la plantilla no es válido.`);
  if (typeof raw.id !== "string" || raw.id === "") fail(`Widget ${index}: falta "id".`);
  if (typeof raw.type !== "string" || raw.type === "") fail(`Widget ${index}: falta "type".`);
  return {
    id: raw.id,
    type: raw.type,
    layout: isRecord(raw.layout) ? raw.layout : {},
    config: isRecord(raw.config) ? raw.config : {},
    locked: typeof raw.locked === "boolean" ? raw.locked : false,
  };
}

export function parsePanelTemplate(raw: unknown): PanelTemplate {
  if (!isRecord(raw)) fail("La plantilla recibida no es un objeto.");
  if (typeof raw.id !== "string" || raw.id === "") fail('La plantilla no tiene "id".');
  if (typeof raw.name !== "string" || raw.name === "") fail('La plantilla no tiene "name".');
  return {
    id: raw.id,
    name: raw.name,
    category:
      typeof raw.category === "string" && raw.category !== ""
        ? raw.category
        : DEFAULT_TEMPLATE_CATEGORY,
    description: typeof raw.description === "string" ? raw.description : "",
    color: typeof raw.color === "number" && Number.isFinite(raw.color) ? raw.color : 160,
    icon: typeof raw.icon === "string" ? raw.icon : "",
    widgets: Array.isArray(raw.widgets) ? raw.widgets.map(parseWidget) : [],
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : "",
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
  };
}

export function parsePanelTemplates(raw: unknown): PanelTemplate[] {
  if (!Array.isArray(raw)) fail("La lista de plantillas no es un arreglo.");
  return raw.map(parsePanelTemplate);
}

export function parseCreatePanelFromTemplateResult(
  raw: unknown,
): CreatePanelFromTemplateResult {
  if (!isRecord(raw) || !isRecord(raw.panel)) fail("Respuesta inválida al crear el panel.");
  if (typeof raw.panel.id !== "string" || raw.panel.id === "") {
    fail("El panel creado no tiene id.");
  }
  const widgetIds = Array.isArray(raw.widgetIds)
    ? raw.widgetIds.filter((id): id is string => typeof id === "string")
    : [];
  return { panelId: raw.panel.id, widgetIds };
}

// ─── Reglas de validación de formulario ───────────────────────────────────

export function validateTemplateName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "El nombre de la plantilla es requerido";
  if (trimmed.length > TEMPLATE_NAME_MAX) {
    return `El nombre no puede exceder ${TEMPLATE_NAME_MAX} caracteres`;
  }
  return null;
}

export function validateTemplateCategory(category: string): string | null {
  if (category.trim().length > TEMPLATE_CATEGORY_MAX) {
    return `La categoría no puede exceder ${TEMPLATE_CATEGORY_MAX} caracteres`;
  }
  return null;
}

export function validateTemplateDescription(description: string): string | null {
  if (description.trim().length > TEMPLATE_DESCRIPTION_MAX) {
    return `La descripción no puede exceder ${TEMPLATE_DESCRIPTION_MAX} caracteres`;
  }
  return null;
}

/** Agrupa por categoría conservando el orden recibido (el backend ya ordena). */
export function groupTemplatesByCategory(
  templates: PanelTemplate[],
): Array<{ category: string; templates: PanelTemplate[] }> {
  const groups = new Map<string, PanelTemplate[]>();
  for (const template of templates) {
    const list = groups.get(template.category) ?? [];
    list.push(template);
    groups.set(template.category, list);
  }
  return Array.from(groups, ([category, items]) => ({ category, templates: items }));
}
