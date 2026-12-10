import { useLayoutEffect, useState, type RefObject } from "react";
import type { DropdownPosition } from "./dropdown.types";

/** Margen (px) que se deja entre el menú y el borde del viewport. */
export const VIEWPORT_MARGIN = 8;
/** Separación (px) entre trigger y menú; debe coincidir con `--spacing-2` en dropdown.css. */
export const TRIGGER_GAP = 8;
/** Alto mínimo (px) al limitar el menú cuando no cabe en ningún lado. */
const MIN_MENU_HEIGHT = 96;

export interface ViewportPlacement {
  /** Posición efectiva (la preferida, o la volteada si se saldría de pantalla). */
  placement: DropdownPosition;
  /** Alto máximo a aplicar cuando el menú no cabe ni arriba ni abajo; `undefined` si cabe. */
  maxHeight: number | undefined;
}

type Vertical = "top" | "bottom";
type Horizontal = "start" | "end";

/**
 * Calcula (puro, sin DOM) la mejor posición del menú dentro del viewport.
 * Respeta `preferred` y solo voltea un eje cuando se desborda y el lado
 * contrario sí cabe. Si no cabe en ninguno, se queda con el lado de mayor
 * espacio y devuelve el `maxHeight` que permite hacer scroll interno.
 */
export function resolvePlacement(
  preferred: DropdownPosition,
  trigger: Pick<DOMRect, "top" | "bottom" | "left" | "right">,
  menu: { width: number; height: number },
  viewport: { width: number; height: number },
): ViewportPlacement {
  const [preferredV, preferredH] = preferred.split("-") as [Vertical, Horizontal];

  // Eje vertical
  const spaceBelow = viewport.height - trigger.bottom - TRIGGER_GAP - VIEWPORT_MARGIN;
  const spaceAbove = trigger.top - TRIGGER_GAP - VIEWPORT_MARGIN;
  const fitsBelow = menu.height <= spaceBelow;
  const fitsAbove = menu.height <= spaceAbove;

  let vertical: Vertical = preferredV;
  let maxHeight: number | undefined;

  const preferredFits = preferredV === "bottom" ? fitsBelow : fitsAbove;
  const otherFits = preferredV === "bottom" ? fitsAbove : fitsBelow;

  if (!preferredFits) {
    if (otherFits) {
      vertical = preferredV === "bottom" ? "top" : "bottom";
    } else {
      vertical = spaceBelow >= spaceAbove ? "bottom" : "top";
      maxHeight = Math.max(
        Math.floor(vertical === "bottom" ? spaceBelow : spaceAbove),
        MIN_MENU_HEIGHT,
      );
    }
  }

  // Eje horizontal
  const fitsStart = trigger.left + menu.width <= viewport.width - VIEWPORT_MARGIN;
  const fitsEnd = trigger.right - menu.width >= VIEWPORT_MARGIN;

  let horizontal: Horizontal = preferredH;
  if (preferredH === "start" && !fitsStart && fitsEnd) horizontal = "end";
  else if (preferredH === "end" && !fitsEnd && fitsStart) horizontal = "start";

  return { placement: `${vertical}-${horizontal}`, maxHeight };
}

/**
 * Voltea la posición preferida del menú cuando se saldría del viewport.
 * Usa `useLayoutEffect` para medir antes de pintar (sin saltos visibles) y
 * vuelve a medir en `resize` y en cualquier `scroll` (fase de captura, para
 * incluir contenedores con scroll propio).
 */
export function useViewportPlacement(
  isOpen: boolean,
  preferred: DropdownPosition,
  menuRef: RefObject<HTMLElement | null>,
  triggerRef: RefObject<HTMLElement | null>,
): ViewportPlacement {
  const [result, setResult] = useState<ViewportPlacement>({
    placement: preferred,
    maxHeight: undefined,
  });

  useLayoutEffect(() => {
    if (!isOpen) return;

    function compute() {
      const menu = menuRef.current;
      const trigger = triggerRef.current;
      if (!menu || !trigger) return;

      const menuRect = menu.getBoundingClientRect();
      // Si ya hay un max-height aplicado, getBoundingClientRect devuelve el
      // alto recortado: scrollHeight conserva el alto natural del contenido.
      const next = resolvePlacement(
        preferred,
        trigger.getBoundingClientRect(),
        {
          width: menuRect.width,
          height: Math.max(menuRect.height, menu.scrollHeight),
        },
        { width: window.innerWidth, height: window.innerHeight },
      );

      // Evita renders extra en cada evento de scroll si nada cambió.
      setResult((prev) =>
        prev.placement === next.placement && prev.maxHeight === next.maxHeight
          ? prev
          : next,
      );
    }

    compute();
    window.addEventListener("resize", compute);
    window.addEventListener("scroll", compute, true);
    return () => {
      window.removeEventListener("resize", compute);
      window.removeEventListener("scroll", compute, true);
    };
  }, [isOpen, preferred, menuRef, triggerRef]);

  return result;
}
