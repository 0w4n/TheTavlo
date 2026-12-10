import { describe, expect, it } from "vitest";
import type { Panel } from "#features/panels/domain/panel.entity";
import { panelsReducer, type PanelsState } from "./panelReducer";

function makePanel(id: string): Panel {
  return { id, parentId: null, name: id } as Panel;
}

function loadedState(currentId: string, subPanels: Panel[]): PanelsState {
  return {
    status: "panel",
    currentPanel: makePanel(currentId),
    subPanels,
    subPanelsLoaded: true,
  };
}

describe("panelsReducer — subPanelsLoaded", () => {
  it("FETCH_PANELS_SUCCESS con panel nuevo: hijos sin cargar", () => {
    const next = panelsReducer(
      { status: "loading" },
      { type: "FETCH_PANELS_SUCCESS", payload: [makePanel("home")] },
    );
    expect(next).toMatchObject({ status: "panel", subPanels: [], subPanelsLoaded: false });
  });

  it("FETCH_PANELS_SUCCESS con el mismo panel conserva hijos y bandera", () => {
    const hijo = makePanel("hijo");
    const next = panelsReducer(loadedState("home", [hijo]), {
      type: "FETCH_PANELS_SUCCESS",
      payload: [makePanel("home")],
    });
    expect(next).toMatchObject({ subPanels: [hijo], subPanelsLoaded: true });
  });

  it("FETCH_SUBPANELS_SUCCESS marca los hijos como cargados (también si son 0)", () => {
    const state: PanelsState = {
      status: "panel",
      currentPanel: makePanel("home"),
      subPanels: [],
      subPanelsLoaded: false,
    };
    const next = panelsReducer(state, {
      type: "FETCH_SUBPANELS_SUCCESS",
      payload: { parentId: "home", panels: [] },
    });
    expect(next).toMatchObject({ subPanels: [], subPanelsLoaded: true });
  });

  it("FETCH_SUBPANELS_SUCCESS obsoleto (otro padre) se descarta", () => {
    const state: PanelsState = {
      status: "panel",
      currentPanel: makePanel("home"),
      subPanels: [],
      subPanelsLoaded: false,
    };
    const next = panelsReducer(state, {
      type: "FETCH_SUBPANELS_SUCCESS",
      payload: { parentId: "otro", panels: [makePanel("x")] },
    });
    expect(next).toBe(state);
  });

  it("SELECT_PANEL de un panel distinto reinicia hijos y bandera", () => {
    const next = panelsReducer(loadedState("a", [makePanel("x")]), {
      type: "SELECT_PANEL",
      payload: makePanel("b"),
    });
    expect(next).toMatchObject({ subPanels: [], subPanelsLoaded: false });
  });

  it("SELECT_PANEL del mismo panel (objeto nuevo) conserva los hijos ya cargados", () => {
    const hijo = makePanel("x");
    const next = panelsReducer(loadedState("a", [hijo]), {
      type: "SELECT_PANEL",
      payload: makePanel("a"),
    });
    expect(next).toMatchObject({ subPanels: [hijo], subPanelsLoaded: true });
  });

  it("una mutación (CREATE_PANEL_SUCCESS) no reinicia la bandera", () => {
    const next = panelsReducer(loadedState("a", []), {
      type: "CREATE_PANEL_SUCCESS",
      payload: makePanel("nuevo"),
    });
    expect(next).toMatchObject({ subPanelsLoaded: true });
  });
});
