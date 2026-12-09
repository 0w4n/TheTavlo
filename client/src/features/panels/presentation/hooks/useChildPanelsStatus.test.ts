import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import type { Panel } from "#features/panels/domain/panel.entity";
import type { PanelsState } from "../context/panelReducer";

const { panelsState } = vi.hoisted(() => ({
  panelsState: { value: { status: "loading" } as PanelsState },
}));

vi.mock("./usePanels", () => ({
  default: () => ({ state: panelsState.value }),
}));

const { default: useChildPanelsStatus } = await import("./useChildPanelsStatus");

function makePanel(id: string): Panel {
  return { id, parentId: null, name: id } as Panel;
}

function panelState(overrides: {
  currentId: string;
  subPanels: Panel[];
  subPanelsLoaded: boolean;
}): PanelsState {
  return {
    status: "panel",
    currentPanel: makePanel(overrides.currentId),
    subPanels: overrides.subPanels,
    subPanelsLoaded: overrides.subPanelsLoaded,
  };
}

describe("useChildPanelsStatus", () => {
  beforeEach(() => {
    panelsState.value = { status: "loading" };
  });

  it("loading mientras el contexto de paneles carga", () => {
    const { result } = renderHook(() => useChildPanelsStatus());
    expect(result.current).toBe("loading");
  });

  it("loading si hay error en el contexto", () => {
    panelsState.value = { status: "error" };
    const { result } = renderHook(() => useChildPanelsStatus());
    expect(result.current).toBe("loading");
  });

  it("loading mientras no llegó la primera lectura de hijos (aunque la lista esté vacía)", () => {
    panelsState.value = panelState({ currentId: "a", subPanels: [], subPanelsLoaded: false });
    const { result } = renderHook(() => useChildPanelsStatus());
    expect(result.current).toBe("loading");
  });

  it("empty cuando ya cargó y no hay hijos", () => {
    panelsState.value = panelState({ currentId: "a", subPanels: [], subPanelsLoaded: true });
    const { result } = renderHook(() => useChildPanelsStatus());
    expect(result.current).toBe("empty");
  });

  it("hasChildren cuando hay al menos un hijo", () => {
    panelsState.value = panelState({
      currentId: "a",
      subPanels: [makePanel("b")],
      subPanelsLoaded: true,
    });
    const { result } = renderHook(() => useChildPanelsStatus());
    expect(result.current).toBe("hasChildren");
  });

  it("loading si el panel activo del contexto no es el esperado (estado de la vista anterior)", () => {
    panelsState.value = panelState({
      currentId: "anterior",
      subPanels: [makePanel("x")],
      subPanelsLoaded: true,
    });
    const { result } = renderHook(() => useChildPanelsStatus("nuevo"));
    expect(result.current).toBe("loading");
  });

  it("usa el estado cuando el panel activo coincide con el esperado", () => {
    panelsState.value = panelState({ currentId: "a", subPanels: [], subPanelsLoaded: true });
    const { result } = renderHook(() => useChildPanelsStatus("a"));
    expect(result.current).toBe("empty");
  });
});
