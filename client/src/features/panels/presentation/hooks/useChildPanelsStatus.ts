import usePanels from "./usePanels";

/**
 * - `loading`: todavía no sabemos si el panel tiene hijos (carga en curso,
 *   error, o el estado aún pertenece a otro panel).
 * - `empty`: el panel ya cargó y no tiene paneles hijos.
 * - `hasChildren`: tiene al menos un panel hijo.
 */
export type ChildPanelsStatus = "loading" | "empty" | "hasChildren";

/**
 * Indica si el panel mostrado tiene paneles hijos, sin confundir "vacío" con
 * "aún cargando". Si se pasa `expectedPanelId`, el resultado solo vale cuando
 * el panel activo del contexto es ese (evita usar hijos de la vista anterior
 * durante el primer render tras navegar).
 */
export default function useChildPanelsStatus(
  expectedPanelId?: string,
): ChildPanelsStatus {
  const { state } = usePanels();

  if (state.status !== "panel" || !state.subPanelsLoaded) return "loading";
  if (expectedPanelId !== undefined && state.currentPanel.id !== expectedPanelId) {
    return "loading";
  }
  return state.subPanels.length > 0 ? "hasChildren" : "empty";
}
