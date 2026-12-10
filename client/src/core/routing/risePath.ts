import type { ShouldRevalidateFunction } from "react-router-dom";

export const RISE_PARAM = "rise";

/** `?rise` y `?rise=` cuentan como activo. */
export function hasRiseParam(search: string): boolean {
  return new URLSearchParams(search).has(RISE_PARAM);
}

/** Añade/quita `rise` conservando el resto de la query. Formato: `?a=1&rise`. */
export function setRiseParam(search: string, on: boolean): string {
  const params = new URLSearchParams(search);
  params.delete(RISE_PARAM);
  const rest = params.toString();
  if (!on) return rest ? `?${rest}` : "";
  return rest ? `?${rest}&${RISE_PARAM}` : `?${RISE_PARAM}`;
}

/** Abrir/cerrar Rise solo cambia `?rise`: no hay que volver a ejecutar el loader del panel. */
export const skipRevalidateOnRiseToggle: ShouldRevalidateFunction = ({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}) => {
  if (currentUrl.pathname === nextUrl.pathname) {
    const a = new URLSearchParams(currentUrl.search);
    const b = new URLSearchParams(nextUrl.search);
    a.delete(RISE_PARAM);
    b.delete(RISE_PARAM);
    if (a.toString() === b.toString()) return false;
  }
  return defaultShouldRevalidate;
};