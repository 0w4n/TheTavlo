import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { hasRiseParam, setRiseParam } from "#core/routing/risePath";

interface RiseNavState {
  riseOpenedInApp?: boolean;
}

/**
 * Rise ⇄ URL: abierto ⇔ la URL lleva `?rise` (`/home?rise`, `/home/<pid>/...?rise`).
 * Abrir hace push (Atrás cierra); si se llegó por URL directa, cerrar reemplaza la entrada.
 */
export function useRiseRoute() {
  const { pathname, search, hash, state } = useLocation();
  const navigate = useNavigate();
  const isOpen = hasRiseParam(search);
  const openedInApp = (state as RiseNavState | null)?.riseOpenedInApp === true;

  const open = useCallback(() => {
    if (hasRiseParam(search)) return;
    navigate({ pathname, search: setRiseParam(search, true), hash }, { state: { riseOpenedInApp: true } });
  }, [navigate, pathname, search, hash]);

  const close = useCallback(() => {
    if (openedInApp) {
      navigate(-1);
      return;
    }
    navigate({ pathname, search: setRiseParam(search, false), hash }, { replace: true });
  }, [navigate, openedInApp, pathname, search, hash]);

  return { isOpen, open, close };
}