import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { PanelTemplate } from "#features/panels/domain/panelTemplate.entity";

const { hookState } = vi.hoisted(() => ({
  hookState: {
    templates: [] as PanelTemplate[],
    create: vi.fn(),
  },
}));

vi.mock("#features/panels/presentation/hooks/usePanelTemplates", () => ({
  default: () => ({
    templates: hookState.templates,
    status: "ready",
    error: null,
    loadTemplates: vi.fn().mockResolvedValue(undefined),
    createPanelFromTemplate: hookState.create,
  }),
}));

const { default: TemplatesContent } = await import("./TemplatesContent");
const { default: TemplatesModal } = await import("./TemplatesModal");

function makeTemplate(id: string, name: string): PanelTemplate {
  return {
    id,
    name,
    category: "General",
    description: "",
    color: 100,
    icon: "",
    widgets: [],
    createdAt: "",
    updatedAt: "",
  };
}

function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname}|{JSON.stringify(location.state)}
    </output>
  );
}

function renderInRouter(ui: React.ReactNode) {
  return render(
    <MemoryRouter initialEntries={["/home"]}>
      <Routes>
        <Route path="*" element={ui} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  hookState.templates = [makeTemplate("t1", "Semana")];
  hookState.create = vi.fn().mockResolvedValue({ ok: true, value: { panelId: "nuevo" } });
});

describe("TemplatesModal — botón «Abrir en página completa»", () => {
  it("muestra el icono en la cabecera y NO un enlace de texto en el cuerpo", () => {
    renderInRouter(
      <TemplatesModal onClose={vi.fn()} parentPanelId="p2" parentChainIds={["p1", "p2"]} />,
    );

    expect(screen.getByRole("button", { name: "Abrir en página completa" })).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("navega a /marketplace/templates conservando el panel padre", () => {
    renderInRouter(
      <TemplatesModal onClose={vi.fn()} parentPanelId="p2" parentChainIds={["p1", "p2"]} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Abrir en página completa" }));

    expect(screen.getByTestId("location").textContent).toBe(
      '/marketplace/templates|{"parentPanelId":"p2","parentChainIds":["p1","p2"]}',
    );
  });

  it("sin panel padre conocido navega sin estado (la página usará Home)", () => {
    renderInRouter(<TemplatesModal onClose={vi.fn()} parentPanelId="" parentChainIds={[]} />);

    fireEvent.click(screen.getByRole("button", { name: "Abrir en página completa" }));

    expect(screen.getByTestId("location").textContent).toBe("/marketplace/templates|null");
  });
});

describe("TemplatesContent — modo página", () => {
  it("no monta el modal, pero conserva la lista de plantillas", () => {
    renderInRouter(
      <TemplatesContent
        mode="page"
        parentPanelId="home-1"
        parentChainIds={[]}
        onClose={vi.fn()}
      />,
    );

    expect(document.querySelector(".modal-overlay")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Plantillas" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Semana/ })).toBeTruthy();
  });

  it("crear un panel navega a él y NO llama a onClose", async () => {
    const onClose = vi.fn();
    renderInRouter(
      <TemplatesContent
        mode="page"
        parentPanelId="home-1"
        parentChainIds={["a"]}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Semana/ }));
    fireEvent.click(screen.getByRole("button", { name: "Crear panel" }));

    await waitFor(() =>
      expect(screen.getByTestId("location").textContent).toContain("/home/a/nuevo"),
    );
    expect(hookState.create).toHaveBeenCalledWith({
      templateId: "t1",
      parentId: "home-1",
      name: undefined,
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("sin panel padre resuelto, «Crear panel» queda deshabilitado", () => {
    renderInRouter(
      <TemplatesContent mode="page" parentPanelId="" parentChainIds={[]} onClose={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Semana/ }));

    expect(
      (screen.getByRole("button", { name: "Crear panel" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});

describe("TemplatesContent — modo modal", () => {
  it("crear un panel cierra el modal y navega", async () => {
    const onClose = vi.fn();
    renderInRouter(
      <TemplatesContent
        mode="modal"
        parentPanelId="home-1"
        parentChainIds={[]}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Semana/ }));
    fireEvent.click(screen.getByRole("button", { name: "Crear panel" }));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId("location").textContent).toContain("/home/nuevo");
  });
});
