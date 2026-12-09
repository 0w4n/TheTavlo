import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ModalHeader } from "./components";
import { ModalOrPage } from "./ModalOrPage";

describe("ModalHeader — botón «Abrir en página completa»", () => {
  it("no aparece si no se pasa onOpenAsPage", () => {
    render(<ModalHeader title="Plantillas" onClose={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Abrir en página completa" })).toBeNull();
    expect(screen.getByRole("button", { name: "Cerrar modal" })).toBeTruthy();
  });

  it("aparece junto al de cerrar y llama a onOpenAsPage (sin cerrar el modal)", () => {
    const onOpenAsPage = vi.fn();
    const onClose = vi.fn();
    render(<ModalHeader title="Plantillas" onClose={onClose} onOpenAsPage={onOpenAsPage} />);

    const button = screen.getByRole("button", { name: "Abrir en página completa" });
    expect(button.getAttribute("title")).toBe("Abrir en página completa");
    expect(button.querySelector(".ti-external-link")).not.toBeNull();

    fireEvent.click(button);
    expect(onOpenAsPage).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("ModalOrPage — modo modal", () => {
  it("renderiza el overlay del modal y el botón de página solo con onOpenAsPage", () => {
    const { rerender } = render(
      <ModalOrPage mode="modal" title="Plantillas" onClose={vi.fn()}>
        <p>Contenido</p>
      </ModalOrPage>,
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Contenido")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Abrir en página completa" })).toBeNull();

    rerender(
      <ModalOrPage mode="modal" title="Plantillas" onClose={vi.fn()} onOpenAsPage={vi.fn()}>
        <p>Contenido</p>
      </ModalOrPage>,
    );
    expect(screen.getByRole("button", { name: "Abrir en página completa" })).toBeTruthy();
  });

  it("pone el footer dentro de Modal.Footer", () => {
    render(
      <ModalOrPage mode="modal" title="T" onClose={vi.fn()} footer={<button>Crear</button>}>
        <p>x</p>
      </ModalOrPage>,
    );
    expect(document.querySelector(".modal__footer")?.textContent).toBe("Crear");
  });
});

describe("ModalOrPage — modo página", () => {
  const renderPage = (onClose = vi.fn()) =>
    render(
      <ModalOrPage
        mode="page"
        title="Plantillas"
        icon="IconTemplate"
        onClose={onClose}
        onOpenAsPage={vi.fn()}
        footer={<button>Crear</button>}
      >
        <p>Contenido</p>
      </ModalOrPage>,
    );

  it("no monta nada de modal: ni overlay, ni dialog, ni clases modal__*, ni scroll lock", () => {
    const { container } = renderPage();

    expect(document.querySelector(".modal-overlay")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(container.querySelector("[class*='modal__']")).toBeNull();
    expect(document.querySelector("[data-modal-portal]")).toBeNull();
    expect(document.body.classList.contains("modal-open")).toBe(false);
  });

  it("es una página normal: <main>, un único h1 con foco, contenido y footer", () => {
    renderPage();

    expect(screen.getByRole("main")).toBeTruthy();
    const heading = screen.getByRole("heading", { level: 1, name: "Plantillas" });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText("Contenido")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Crear" })).toBeTruthy();
  });

  it("ignora onOpenAsPage (no tiene sentido ya estando en la página)", () => {
    renderPage();
    expect(screen.queryByRole("button", { name: "Abrir en página completa" })).toBeNull();
  });

  it("Escape no hace nada; el botón Volver llama a onClose", () => {
    const onClose = vi.fn();
    renderPage(onClose);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Volver" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("pageAs=\"section\" evita un segundo <main> cuando el layout ya aporta el suyo", () => {
    render(
      <main>
        <ModalOrPage mode="page" pageAs="section" title="Plugins" onClose={vi.fn()}>
          <p>x</p>
        </ModalOrPage>
      </main>,
    );
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Plugins" })).toBeTruthy();
  });

  it("backLabel personaliza el texto del botón de volver", () => {
    render(
      <ModalOrPage mode="page" title="Plugins" backLabel="Marketplace" onClose={vi.fn()}>
        <p>x</p>
      </ModalOrPage>,
    );
    expect(screen.getByRole("button", { name: "Marketplace" })).toBeTruthy();
  });
});
