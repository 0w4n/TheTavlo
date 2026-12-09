import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Panel } from "#features/panels/domain/panel.entity";

vi.mock("#features/panels/components/templates/modal/ConvertToTemplateDialog", () => ({
  default: ({ panel, onClose }: { panel: Panel; onClose: () => void }) => (
    <div data-testid="convert-dialog">
      {panel.id}
      <button onClick={onClose}>cerrar-dialogo</button>
    </div>
  ),
}));

const { default: Breadcrumb } = await import("./breadcrumb");

function makePanel(id: string, name = id): Panel {
  return { id, name, parentId: null, color: 100, icon: "" } as unknown as Panel;
}

function renderBreadcrumb(props: Partial<React.ComponentProps<typeof Breadcrumb>> = {}) {
  const panels = props.panels ?? [makePanel("home", "Inicio"), makePanel("a"), makePanel("b")];
  return render(
    <MemoryRouter>
      <Breadcrumb panels={panels} {...props} />
    </MemoryRouter>,
  );
}

// Los ítems `portalModal` se renderizan como <button> (ModalPortal), no como menuitem.
const convertItem = () => screen.getByRole("button", { name: /Convertirlo en plantilla/ });
const menuTrigger = () => screen.getByRole("button", { name: "Más acciones del panel" });

describe("Breadcrumb — menú ⋮ del panel", () => {
  it("el trigger tiene nombre accesible y el menú se abre con clic", () => {
    renderBreadcrumb();
    expect(menuTrigger().getAttribute("aria-expanded")).not.toBe("true");

    fireEvent.click(menuTrigger());

    expect(screen.getByRole("menu")).toBeTruthy();
    expect(convertItem()).toBeTruthy();
  });

  it.each(["Enter", " "])("se puede abrir con el teclado (%j)", (key) => {
    renderBreadcrumb();
    fireEvent.keyDown(menuTrigger(), { key });
    expect(screen.getByRole("menu")).toBeTruthy();
  });

  it("Escape cierra el menú y devuelve el foco al trigger", () => {
    renderBreadcrumb();
    fireEvent.click(menuTrigger());

    fireEvent.keyDown(document, { key: "Escape" });

    expect(document.activeElement).toBe(menuTrigger());
  });

  it("ArrowDown mueve el foco al primer ítem", () => {
    renderBreadcrumb();
    fireEvent.click(menuTrigger());

    fireEvent.keyDown(document, { key: "ArrowDown" });

    expect(document.activeElement).toBe(
      convertItem(),
    );
  });

  it("«Convertirlo en plantilla» abre el diálogo para el ÚLTIMO panel de la cadena", () => {
    renderBreadcrumb({
      panels: [makePanel("home", "Inicio"), makePanel("a"), makePanel("ultimo")],
    });
    fireEvent.click(menuTrigger());

    fireEvent.click(convertItem());

    expect(screen.getByTestId("convert-dialog").textContent).toContain("ultimo");
  });

  it("también apunta al último panel cuando la vista actual es Tareas", () => {
    renderBreadcrumb({
      panels: [makePanel("home", "Inicio"), makePanel("a")],
      currentLabel: "Tareas",
    });
    fireEvent.click(menuTrigger());
    fireEvent.click(convertItem());

    expect(screen.getByTestId("convert-dialog").textContent).toContain("a");
  });

  it("no aparece cuando canConvertToTemplate es false (no dueño / panel compartido)", () => {
    renderBreadcrumb({ canConvertToTemplate: false });
    expect(screen.queryByRole("button", { name: "Más acciones del panel" })).toBeNull();
  });
});

describe("Breadcrumb — migas colapsadas «…»", () => {
  const longChain = [
    makePanel("home", "Inicio"),
    makePanel("a", "Alfa"),
    makePanel("b", "Beta"),
    makePanel("c", "Gamma"),
    makePanel("d", "Delta"),
    makePanel("e", "Epsilon"),
  ];

  it("sigue mostrando el dropdown con los paneles intermedios, independiente del ⋮", () => {
    renderBreadcrumb({ panels: longChain });

    fireEvent.click(screen.getByRole("button", { name: "Mostrar 2 paneles intermedios" }));

    expect(screen.getByRole("menuitem", { name: /Alfa/ })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /Beta/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Convertirlo en plantilla/ })).toBeNull();
  });

  it("el último crumb es la página actual y no es un enlace", () => {
    renderBreadcrumb({ panels: longChain });
    const current = document.querySelector("[aria-current='page']");
    expect(current?.textContent).toContain("Epsilon");
    expect(current?.querySelector("a")).toBeNull();
  });
});
