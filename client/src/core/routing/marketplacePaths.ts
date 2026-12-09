/**
 * Rutas del marketplace — única fuente de verdad para quien necesite
 * enlazarlas (header, modales, páginas). Vive en `core/routing` para que
 * `features/panels` y `features/marketplace` no se importen entre sí.
 */
export const MARKETPLACE_PATHS = {
  root: "/marketplace",
  templates: "/marketplace/templates",
  plugins: "/marketplace/plugins",
} as const;

/** Ruta antigua; redirige a `MARKETPLACE_PATHS.plugins`. */
export const LEGACY_PLUGINS_PATH = "/plugins";

/**
 * Contexto que el modal de Plantillas le pasa a la página
 * `/marketplace/templates` (vía `location.state`) para que el panel nuevo se
 * cree bajo el mismo padre. Es opcional: tras un refresh o un enlace directo
 * no existe y la página usa el panel Home.
 */
export interface TemplatesPageState {
  parentPanelId: string;
  parentChainIds: string[];
}

export function isTemplatesPageState(value: unknown): value is TemplatesPageState {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.parentPanelId === "string" &&
    candidate.parentPanelId !== "" &&
    Array.isArray(candidate.parentChainIds) &&
    candidate.parentChainIds.every((id) => typeof id === "string")
  );
}
