import { createHash, randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import type { Firestore } from "firebase-admin/firestore";
import {
  asBoundedString,
  asObject,
  asOptionalBoundedString,
  asString,
} from "../../trpc/validate.js";

/**
 * Servicio de dominio de plantillas de panel (sin zod: toda la validación son
 * type guards nativos que lanzan `TRPCError`).
 *
 * Modelo en Firestore: `{users|guests}/{uid}/panelTemplates/{templateId}`, con
 * los widgets embebidos en el propio documento (`widgets: TemplateWidget[]`).
 * Los `id` embebidos solo identifican al widget DENTRO de la plantilla: al
 * instanciar un panel se generan documentos de widget nuevos, así que nunca se
 * reutiliza un id entre panel ↔ plantilla ↔ panel (evita colisiones).
 */

export const TEMPLATE_NAME_MAX = 50;
export const TEMPLATE_CATEGORY_MAX = 40;
export const TEMPLATE_DESCRIPTION_MAX = 200;
export const TEMPLATE_MAX_WIDGETS = 100;
export const DEFAULT_TEMPLATE_CATEGORY = "General";
/** Matiz HSL usado cuando la plantilla viene del panel home (color = -1). */
const FALLBACK_PANEL_HUE = 160;

export type AccountType = "users" | "guests";

export interface TemplateOwner {
  uid: string;
  isAnonymous: boolean;
}

export interface TemplateWidget {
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
  widgets: TemplateWidget[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ConvertPanelToTemplateInput {
  panelId: string;
  name?: string;
  category: string;
  description: string;
}

export interface CreatePanelFromTemplateInput {
  templateId: string;
  /** Panel (propio) bajo el que se crea el nuevo; normalmente el panel actual. */
  parentId: string;
  name?: string;
}

// ─── Validación de entrada ────────────────────────────────────────────────

export function parseConvertPanelToTemplateInput(raw: unknown): ConvertPanelToTemplateInput {
  const value = asObject(raw);
  return {
    panelId: asString(value.panelId, "panelId"),
    name: asOptionalBoundedString(value.name, "name", TEMPLATE_NAME_MAX),
    category:
      asOptionalBoundedString(value.category, "category", TEMPLATE_CATEGORY_MAX) ??
      DEFAULT_TEMPLATE_CATEGORY,
    description:
      value.description === undefined || value.description === null || value.description === ""
        ? ""
        : asBoundedString(value.description, "description", TEMPLATE_DESCRIPTION_MAX),
  };
}

export function parseCreatePanelFromTemplateInput(raw: unknown): CreatePanelFromTemplateInput {
  const value = asObject(raw);
  return {
    templateId: asString(value.templateId, "templateId"),
    parentId: asString(value.parentId, "parentId"),
    name: asOptionalBoundedString(value.name, "name", TEMPLATE_NAME_MAX),
  };
}

/** Valida un widget leído de Firestore (o de una plantilla guardada). */
export function parseTemplateWidget(raw: unknown, field = "widget"): Omit<TemplateWidget, "id"> {
  const value = asObject(raw);
  return {
    type: asString(value.type, `${field}.type`),
    layout: asObject(value.layout ?? {}),
    config: asObject(value.config ?? {}),
    locked: typeof value.locked === "boolean" ? value.locked : false,
  };
}

// ─── Reglas puras (testeables sin Firestore) ──────────────────────────────

/** Copia los widgets asignando un `id` nuevo a cada uno (nunca reutiliza el original). */
export function cloneWidgetsWithNewIds(
  widgets: ReadonlyArray<Omit<TemplateWidget, "id"> & { id?: string }>,
  makeId: () => string = randomUUID,
): TemplateWidget[] {
  const used = new Set<string>();
  return widgets.map(({ id: _discarded, ...rest }) => {
    let id = makeId();
    while (used.has(id)) id = makeId();
    used.add(id);
    return {
      ...rest,
      // Copia profunda: la plantilla no debe compartir referencias con el origen.
      layout: structuredClone(rest.layout),
      config: structuredClone(rest.config),
      id,
    };
  });
}

/** Clave de unicidad: mismo nombre dentro de la misma categoría, sin distinguir mayúsculas ni espacios extra. */
export function templateKey(name: string, category: string): string {
  const normalize = (text: string) => text.trim().replace(/\s+/g, " ").toLocaleLowerCase("es");
  return `${normalize(category)}::${normalize(name)}`;
}

/**
 * El id del documento ES el hash de la clave de unicidad. Así `create()` falla
 * de forma atómica si ya existe, sin carrera entre "comprobar" y "guardar".
 */
export function templateDocId(name: string, category: string): string {
  return createHash("sha1").update(templateKey(name, category)).digest("hex").slice(0, 28);
}

export function resolvePanelHue(color: number): number {
  return Number.isFinite(color) && color >= 0 ? color : FALLBACK_PANEL_HUE;
}

// ─── Acceso a datos ───────────────────────────────────────────────────────

function accountTypeOf(owner: TemplateOwner): AccountType {
  return owner.isAnonymous ? "guests" : "users";
}

function panelsCollection(db: Firestore, owner: TemplateOwner) {
  return db.collection(`${accountTypeOf(owner)}/${owner.uid}/panels`);
}

function templatesCollection(db: Firestore, owner: TemplateOwner) {
  return db.collection(`${accountTypeOf(owner)}/${owner.uid}/panelTemplates`);
}

function toDate(value: unknown): Date {
  if (value instanceof Date) return value;
  if (value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
    return value.toDate() as Date;
  }
  return new Date(0);
}

function readTemplate(id: string, raw: unknown): PanelTemplate {
  const value = asObject(raw);
  const widgets = Array.isArray(value.widgets) ? value.widgets : [];
  return {
    id,
    name: asString(value.name, "name"),
    category: typeof value.category === "string" && value.category ? value.category : DEFAULT_TEMPLATE_CATEGORY,
    description: typeof value.description === "string" ? value.description : "",
    color: typeof value.color === "number" ? value.color : FALLBACK_PANEL_HUE,
    icon: typeof value.icon === "string" ? value.icon : "",
    widgets: widgets.map((widget, index) => {
      const parsed = parseTemplateWidget(widget, `widgets[${index}]`);
      const widgetId = asObject(widget).id;
      return { ...parsed, id: typeof widgetId === "string" ? widgetId : randomUUID() };
    }),
    createdAt: toDate(value.createdAt),
    updatedAt: toDate(value.updatedAt),
  };
}

function isAlreadyExists(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 6 || code === "already-exists" || code === "firestore/already-exists";
}

// ─── Casos de uso ─────────────────────────────────────────────────────────

export async function listTemplates(db: Firestore, owner: TemplateOwner): Promise<PanelTemplate[]> {
  const snapshot = await templatesCollection(db, owner).get();
  return snapshot.docs
    .map((document) => readTemplate(document.id, document.data()))
    .sort(
      (a, b) =>
        a.category.localeCompare(b.category, "es") || a.name.localeCompare(b.name, "es"),
    );
}

/**
 * Crea una plantilla a partir de un panel existente (propio). Rechaza con
 * `CONFLICT` si ya hay una plantilla con el mismo nombre en la misma categoría.
 */
export async function convertPanelToTemplate(
  db: Firestore,
  owner: TemplateOwner,
  input: ConvertPanelToTemplateInput,
): Promise<PanelTemplate> {
  const panelRef = panelsCollection(db, owner).doc(input.panelId);
  const panelSnapshot = await panelRef.get();
  if (!panelSnapshot.exists) {
    throw new TRPCError({ code: "NOT_FOUND", message: "El panel no existe." });
  }
  const panel = asObject(panelSnapshot.data());

  const name = (input.name ?? (typeof panel.name === "string" ? panel.name.trim() : "")).trim();
  if (!name) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "La plantilla necesita un nombre." });
  }
  if (name.length > TEMPLATE_NAME_MAX) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `"name" no puede exceder ${TEMPLATE_NAME_MAX} caracteres.`,
    });
  }

  const widgetsSnapshot = await panelRef.collection("widgets").get();
  if (widgetsSnapshot.size > TEMPLATE_MAX_WIDGETS) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Un panel con más de ${TEMPLATE_MAX_WIDGETS} widgets no se puede convertir en plantilla.`,
    });
  }

  const widgets = cloneWidgetsWithNewIds(
    widgetsSnapshot.docs.map((document) => parseTemplateWidget(document.data(), `widgets/${document.id}`)),
  );

  const now = new Date();
  const documentRef = templatesCollection(db, owner).doc(templateDocId(name, input.category));
  const data = {
    name,
    category: input.category,
    description: input.description,
    color: typeof panel.color === "number" ? panel.color : FALLBACK_PANEL_HUE,
    icon: typeof panel.icon === "string" ? panel.icon : "",
    widgets,
    sourcePanelId: input.panelId,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await documentRef.create(data); // atómico: falla si ya existe
  } catch (error) {
    if (isAlreadyExists(error)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `Ya existe una plantilla "${name}" en la categoría "${input.category}".`,
      });
    }
    throw error;
  }

  return { id: documentRef.id, ...data };
}

/**
 * Instancia un panel nuevo (hijo de `parentId`) clonando los widgets de la
 * plantilla con ids nuevos. Panel y widgets se escriben en un único batch.
 */
export async function createPanelFromTemplate(
  db: Firestore,
  owner: TemplateOwner,
  input: CreatePanelFromTemplateInput,
): Promise<{ panel: Record<string, unknown>; widgetIds: string[] }> {
  const [templateSnapshot, parentSnapshot] = await Promise.all([
    templatesCollection(db, owner).doc(input.templateId).get(),
    panelsCollection(db, owner).doc(input.parentId).get(),
  ]);
  if (!templateSnapshot.exists) {
    throw new TRPCError({ code: "NOT_FOUND", message: "La plantilla no existe." });
  }
  if (!parentSnapshot.exists) {
    throw new TRPCError({ code: "NOT_FOUND", message: "El panel padre no existe." });
  }

  const template = readTemplate(templateSnapshot.id, templateSnapshot.data());
  const name = input.name ?? template.name;
  const now = new Date();

  const panelRef = panelsCollection(db, owner).doc();
  const panelData = {
    parentId: parentSnapshot.ref,
    name,
    color: resolvePanelHue(template.color),
    icon: template.icon,
    sharedWith: null,
    createdAt: now,
    updatedAt: now,
  };

  // Ids frescos: se reasignan en la plantilla leída y, además, cada widget
  // del panel nuevo es un documento nuevo (`doc()` genera su propio id).
  const widgetIds: string[] = [];
  const batch = db.batch();
  batch.set(panelRef, panelData);
  for (const widget of cloneWidgetsWithNewIds(template.widgets)) {
    const widgetRef = panelRef.collection("widgets").doc();
    widgetIds.push(widgetRef.id);
    const { id: _templateWidgetId, ...widgetData } = widget;
    batch.set(widgetRef, { ...widgetData, createdAt: now, updatedAt: now });
  }
  await batch.commit();

  return {
    panel: { id: panelRef.id, ...panelData, parentId: parentSnapshot.ref.path },
    widgetIds,
  };
}

