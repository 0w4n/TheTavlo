import test from "node:test";
import assert from "node:assert/strict";

import {
  cloneWidgetsWithNewIds,
  parseConvertPanelToTemplateInput,
  parseCreatePanelFromTemplateInput,
  resolvePanelHue,
  templateDocId,
  templateKey,
} from "./panelTemplates.service.js";

test("cloneWidgetsWithNewIds asigna ids nuevos y no comparte referencias", () => {
  const source = [
    { id: "a", type: "task-list", layout: { lg: { x: 0, y: 0 } }, config: { n: 1 }, locked: false },
    { id: "b", type: "notes", layout: {}, config: {}, locked: true },
  ];
  const cloned = cloneWidgetsWithNewIds(source);

  assert.equal(cloned.length, 2);
  assert.ok(cloned.every((w) => !["a", "b"].includes(w.id)));
  assert.notEqual(cloned[0].id, cloned[1].id);
  assert.notEqual(cloned[0].layout, source[0].layout);
  assert.deepEqual(cloned[0].layout, source[0].layout);
  assert.equal(cloned[1].locked, true);
});

test("cloneWidgetsWithNewIds reintenta si el generador repite un id", () => {
  const ids = ["x", "x", "y"];
  const cloned = cloneWidgetsWithNewIds(
    [
      { type: "a", layout: {}, config: {}, locked: false },
      { type: "b", layout: {}, config: {}, locked: false },
    ],
    () => ids.shift() as string,
  );
  assert.deepEqual(cloned.map((w) => w.id), ["x", "y"]);
});

test("templateKey/templateDocId ignoran mayúsculas y espacios, pero respetan la categoría", () => {
  assert.equal(templateKey("  Mi  Plantilla ", "Trabajo"), templateKey("mi plantilla", "trabajo"));
  assert.equal(templateDocId("Mi plantilla", "Trabajo"), templateDocId(" MI   plantilla", "trabajo "));
  assert.notEqual(templateDocId("Mi plantilla", "Trabajo"), templateDocId("Mi plantilla", "Estudio"));
});

test("parseConvertPanelToTemplateInput aplica valores por defecto y recorta", () => {
  const input = parseConvertPanelToTemplateInput({ panelId: "p1", name: "  Semana  " });
  assert.deepEqual(input, { panelId: "p1", name: "Semana", category: "General", description: "" });
});

test("parseConvertPanelToTemplateInput rechaza entradas inválidas", () => {
  assert.throws(() => parseConvertPanelToTemplateInput(null));
  assert.throws(() => parseConvertPanelToTemplateInput({}));
  assert.throws(() => parseConvertPanelToTemplateInput({ panelId: "p", name: 5 }));
  assert.throws(() => parseConvertPanelToTemplateInput({ panelId: "p", name: "x".repeat(51) }));
});

test("parseCreatePanelFromTemplateInput exige templateId y parentId", () => {
  assert.deepEqual(parseCreatePanelFromTemplateInput({ templateId: "t", parentId: "p" }), {
    templateId: "t",
    parentId: "p",
    name: undefined,
  });
  assert.throws(() => parseCreatePanelFromTemplateInput({ templateId: "t" }));
  assert.throws(() => parseCreatePanelFromTemplateInput({ parentId: "p" }));
});

test("resolvePanelHue evita el color -1 reservado al panel home", () => {
  assert.equal(resolvePanelHue(-1), 160);
  assert.equal(resolvePanelHue(Number.NaN), 160);
  assert.equal(resolvePanelHue(210), 210);
});
