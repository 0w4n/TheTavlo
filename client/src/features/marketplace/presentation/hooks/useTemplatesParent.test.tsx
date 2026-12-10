import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { PropsWithChildren } from "react";
import type { Panel } from "#features/panels/domain/panel.entity";
import type { PanelsState } from "#features/panels/presentation/context/panelReducer";

const { panels } = vi.hoisted(() => ({
  panels: {
    state: { status: "loading" } as PanelsState,
    fetchHomePanel: vi.fn(),
  },
}));

vi.mock("#features/panels/presentation/hooks/usePanels", () => ({
  default: () => ({ state: panels.state, fetchHomePanel: panels.fetchHomePanel }),
}));

const { default: useTemplatesParent } = await import("./useTemplatesParent");

const wrapperWith =
  (state?: unknown) =>
  ({ children }: PropsWithChildren) => (
    <MemoryRouter initialEntries={[{ pathname: "/marketplace/templates", state }]}>
      {children}
    </MemoryRouter>
  );

beforeEach(() => {
  panels.fetchHomePanel = vi.fn().mockResolvedValue(undefined);
  panels.state = {
    status: "panel",
    currentPanel: { id: "home-1" } as Panel,
    subPanels: [],
    subPanelsLoaded: true,
  };
});

describe("useTemplatesParent", () => {
  it("usa el panel que mandó el modal y no toca el contexto de paneles", () => {
    const { result } = renderHook(() => useTemplatesParent(), {
      wrapper: wrapperWith({ parentPanelId: "p2", parentChainIds: ["p1", "p2"] }),
    });

    expect(result.current).toEqual({ parentPanelId: "p2", parentChainIds: ["p1", "p2"] });
    expect(panels.fetchHomePanel).not.toHaveBeenCalled();
  });

  it("sin estado de ruta: espera a cargar Home y usa su id", async () => {
    const { result } = renderHook(() => useTemplatesParent(), { wrapper: wrapperWith() });

    // Antes de que termine fetchHomePanel no se fía del panel activo previo.
    expect(result.current.parentPanelId).toBe("");

    await waitFor(() =>
      expect(result.current).toEqual({ parentPanelId: "home-1", parentChainIds: [] }),
    );
    expect(panels.fetchHomePanel).toHaveBeenCalledTimes(1);
  });

  it("ignora un estado de ruta inválido y cae en Home", async () => {
    const { result } = renderHook(() => useTemplatesParent(), {
      wrapper: wrapperWith({ parentPanelId: 123 }),
    });

    await waitFor(() => expect(result.current.parentPanelId).toBe("home-1"));
  });
});
