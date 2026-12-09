import { describe, expect, it } from "vitest";
import {
  groupTemplatesByCategory,
  parseCreatePanelFromTemplateResult,
  parsePanelTemplate,
  parsePanelTemplates,
  validateTemplateCategory,
  validateTemplateDescription,
  validateTemplateName,
  type PanelTemplate,
} from "./panelTemplate.entity";

const raw = {
  id: "t1",
  name: "Semana",
  category: "Trabajo",
  description: "Plan semanal",
  color: 210,
  icon: "IconCalendar",
  widgets: [{ id: "w1", type: "task-list", layout: { lg: { x: 0 } }, config: {}, locked: false }],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("parsePanelTemplate", () => {
  it("acepta una plantilla válida", () => {
    const template = parsePanelTemplate(raw);
    expect(template.name).toBe("Semana");
    expect(template.widgets).toHaveLength(1);
  });

  it("aplica valores por defecto", () => {
    const template = parsePanelTemplate({ id: "t", name: "N" });
    expect(template.category).toBe("General");
    expect(template.widgets).toEqual([]);
    expect(template.description).toBe("");
  });

  it.each([null, "x", 5, [], {}, { id: "t" }, { id: "t", name: "N", widgets: [{}] }])(
    "rechaza %j",
    (value) => {
      expect(() => parsePanelTemplate(value)).toThrow();
    },
  );

  it("parsePanelTemplates exige un arreglo", () => {
    expect(parsePanelTemplates([raw])).toHaveLength(1);
    expect(() => parsePanelTemplates({})).toThrow();
  });
});

describe("parseCreatePanelFromTemplateResult", () => {
  it("extrae el id del panel y los ids de widgets", () => {
    expect(
      parseCreatePanelFromTemplateResult({ panel: { id: "p9" }, widgetIds: ["a", 3, "b"] }),
    ).toEqual({ panelId: "p9", widgetIds: ["a", "b"] });
  });

  it("rechaza respuestas sin panel.id", () => {
    expect(() => parseCreatePanelFromTemplateResult({})).toThrow();
    expect(() => parseCreatePanelFromTemplateResult({ panel: {} })).toThrow();
  });
});

describe("validadores de formulario", () => {
  it("nombre", () => {
    expect(validateTemplateName("  ")).not.toBeNull();
    expect(validateTemplateName("x".repeat(51))).not.toBeNull();
    expect(validateTemplateName("Ok")).toBeNull();
  });
  it("categoría y descripción", () => {
    expect(validateTemplateCategory("x".repeat(41))).not.toBeNull();
    expect(validateTemplateCategory("")).toBeNull();
    expect(validateTemplateDescription("x".repeat(201))).not.toBeNull();
    expect(validateTemplateDescription("ok")).toBeNull();
  });
});

describe("groupTemplatesByCategory", () => {
  it("agrupa conservando el orden", () => {
    const a = { ...parsePanelTemplate(raw), id: "a", category: "A" } as PanelTemplate;
    const b = { ...a, id: "b", category: "B" };
    const c = { ...a, id: "c", category: "A" };
    const groups = groupTemplatesByCategory([a, b, c]);
    expect(groups.map((g) => g.category)).toEqual(["A", "B"]);
    expect(groups[0].templates.map((t) => t.id)).toEqual(["a", "c"]);
  });
});
