import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Dropdown } from "./dropdown";
import { resolvePlacement, VIEWPORT_MARGIN } from "./useViewportPlacement";

type Rect = Pick<DOMRect, "top" | "bottom" | "left" | "right" | "width" | "height">;

function rect(top: number, left: number, width: number, height: number): DOMRect {
  return {
    top,
    left,
    width,
    height,
    bottom: top + height,
    right: left + width,
    x: left,
    y: top,
    toJSON: () => ({}),
  } satisfies Rect & { x: number; y: number; toJSON: () => object } as DOMRect;
}

let triggerRect: DOMRect;
let menuRect: DOMRect;

function setViewport(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: height });
}

function renderDropdown(position?: "bottom-start" | "bottom-end" | "top-start" | "top-end") {
  return render(
    <Dropdown position={position} trigger={<span>Abrir</span>}>
      <Dropdown.Item icon="IconTemplate" label="Uno" onClick={() => {}} />
      <Dropdown.Item icon="IconTemplate" label="Dos" onClick={() => {}} />
    </Dropdown>,
  );
}

function openMenu() {
  fireEvent.click(screen.getByRole("button", { name: "Abrir" }));
  return screen.getByRole("menu");
}

beforeEach(() => {
  setViewport(1024, 768);
  triggerRect = rect(100, 100, 40, 40);
  menuRect = rect(0, 0, 160, 120);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.classList.contains("dropdown__menu")) return menuRect;
    if (this.classList.contains("dropdown__trigger")) return triggerRect;
    return rect(0, 0, 0, 0);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Dropdown — colocación según el viewport", () => {
  it("abre hacia abajo y alineado al inicio por defecto", () => {
    renderDropdown();
    const menu = openMenu();
    expect(menu.className).toContain("dropdown__menu--bottom-start");
  });

  it("respeta la posición preferida cuando cabe", () => {
    triggerRect = rect(400, 500, 40, 40); // espacio de sobra en los cuatro lados
    const menu = (renderDropdown("top-end"), openMenu());
    expect(menu.className).toContain("dropdown__menu--top-end");
  });

  it("se voltea hacia arriba cuando el trigger está cerca del borde inferior", () => {
    triggerRect = rect(700, 100, 40, 40); // 768 - 740 = 28px libres < 120px de menú
    const menu = (renderDropdown(), openMenu());
    expect(menu.className).toContain("dropdown__menu--top-start");
  });

  it("se voltea a `end` cuando el trigger está cerca del borde derecho", () => {
    triggerRect = rect(100, 980, 40, 40); // left + 160 > 1024 - 8
    const menu = (renderDropdown(), openMenu());
    expect(menu.className).toContain("dropdown__menu--bottom-end");
  });

  it("limita el alto con max-height cuando no cabe ni arriba ni abajo", () => {
    setViewport(320, 200);
    triggerRect = rect(80, 10, 40, 40);
    menuRect = rect(0, 0, 160, 400);
    const menu = (renderDropdown(), openMenu());
    expect(menu.style.maxHeight).not.toBe("");
    expect(parseInt(menu.style.maxHeight, 10)).toBeLessThanOrEqual(200);
  });

  it("no aplica max-height cuando el menú cabe", () => {
    const menu = (renderDropdown(), openMenu());
    expect(menu.style.maxHeight).toBe("");
  });

  it("vuelve a colocar el menú al cambiar el tamaño de la ventana", () => {
    const menu = (renderDropdown(), openMenu());
    expect(menu.className).toContain("dropdown__menu--bottom-start");

    triggerRect = rect(700, 100, 40, 40);
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(screen.getByRole("menu").className).toContain("dropdown__menu--top-start");
  });
});

describe("Dropdown — comportamiento existente", () => {
  it("Escape cierra el menú y devuelve el foco al trigger", () => {
    renderDropdown();
    const trigger = screen.getByRole("button", { name: "Abrir" });
    openMenu();

    fireEvent.keyDown(document, { key: "Escape" });
    // El menú sigue montado mientras corre la animación de salida.
    expect(screen.getByRole("menu").className).toContain("dropdown__menu--closing");
    expect(document.activeElement).toBe(trigger);
  });

  it("ArrowDown mueve el foco entre los ítems", () => {
    renderDropdown();
    openMenu();

    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Uno" }));
    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Dos" }));
  });
});

describe("resolvePlacement (puro)", () => {
  const viewport = { width: 1000, height: 800 };
  const menu = { width: 200, height: 150 };
  const at = (top: number, left: number, size = 40) => ({
    top,
    left,
    bottom: top + size,
    right: left + size,
  });

  it("no cambia nada cuando hay espacio", () => {
    expect(resolvePlacement("bottom-start", at(100, 100), menu, viewport)).toEqual({
      placement: "bottom-start",
      maxHeight: undefined,
    });
  });

  it("voltea ambos ejes a la vez en la esquina inferior derecha", () => {
    const result = resolvePlacement("bottom-start", at(750, 950), menu, viewport);
    expect(result.placement).toBe("top-end");
  });

  it("voltea de top a bottom cuando arriba no cabe pero abajo sí", () => {
    const result = resolvePlacement("top-start", at(20, 100), menu, viewport);
    expect(result.placement).toBe("bottom-start");
  });

  it("mantiene el margen con el borde al decidir si cabe", () => {
    // Justo al límite: espacio libre = menu.height + margen → cabe.
    const trigger = at(0, 100);
    const gap = 8;
    const bottomSpace = menu.height + gap + VIEWPORT_MARGIN;
    const v = { width: 1000, height: trigger.bottom + bottomSpace };
    expect(resolvePlacement("bottom-start", trigger, menu, v).placement).toBe("bottom-start");
    const tight = { width: 1000, height: v.height - 1 };
    expect(resolvePlacement("bottom-start", trigger, menu, tight).maxHeight).toBeDefined();
  });
});
