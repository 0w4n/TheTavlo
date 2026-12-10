import { type Panel } from "../../domain/panel.entity";
import type { AppErr } from "#core/appCore/domain/AppCore.type";

/**
 * @param selectedPanel El panel que se encuentra seleccionado
 * @param currentPanel Panel en el que te encuentres
 * @param subPanels Hijos directos de currentPanel. Se recargan desde
 * Firestore únicamente cuando cambia currentPanel.id (ver el efecto en
 * `panelsContext.tsx`); las mutaciones (crear/editar/borrar) lo actualizan
 * en memoria en este reducer, sin volver a leer de Firestore.
 */
export type PanelsState =
  | {
      status: "loading";
    }
  | {
      status: "panel";
      selectedPanel?: Panel;
      currentPanel: Panel;
      subPanels: Panel[];
      /**
       * `false` hasta que llega la primera lectura de hijos del `currentPanel`.
       * Sin esto `subPanels: []` es ambiguo ("aún cargando" vs "sin hijos") y
       * la UI de estado vacío parpadearía en cada navegación.
       */
      subPanelsLoaded: boolean;
    }
  | {
      status: "error";
      error?: AppErr;
    };

type PanelsAction =
  | { type: "FETCH_PANELS_START" }
  | { type: "FETCH_PANELS_SUCCESS"; payload: Panel[] }
  | { type: "FETCH_PANELS_ERROR"; payload: AppErr }
  | {
      type: "FETCH_SUBPANELS_SUCCESS";
      payload: { parentId: string; panels: Panel[] };
    }
  | { type: "FETCH_SUBPANELS_ERROR"; payload: AppErr }
  | {
      type: "FETCH_ARCHIVED_SUCCESS";
      payload: { parentId: string; panels: Panel[] };
    }
  | { type: "FETCH_ARCHIVED_ERROR"; payload: AppErr }
  | { type: "CREATE_PANEL_SUCCESS"; payload: Panel }
  | { type: "ARCHIVED"; payload: Panel }
  | { type: "ARCHIVED_ERROR"; payload: AppErr }
  | { type: "UNARCHIVED"; payload: Panel }
  | { type: "UNARCHIVED_ERROR"; payload: AppErr }
  | { type: "UPDATE_PANEL_SUCCESS"; payload: Panel }
  | { type: "DELETE_PANEL_SUCCESS"; payload: string }
  | { type: "DELETE_PANEL_CASCADE_SUCCESS"; payload: { deletedIds: string[] } }
  | { type: "DELETE_ARCHIVED_SUCCESS"; payload: Panel[] }
  | { type: "DELETE_ARCHIVED_ERROR"; payload: AppErr }
  | { type: "SELECT_PANEL"; payload: Panel }
  | { type: "CLEAR_ERROR" };

export const initialPanelsState: PanelsState = {
  status: "loading",
};

/**
 * Recalcula `subPanels` en memoria tras una mutación (crear/editar) que ya
 * devolvió el `Panel` completo, sin volver a consultar Firestore.
 *
 * Compara `mutated.parentId?.id` contra `currentPanelId` para decidir si el
 * panel mutado pertenece a la lista de hijos del panel activo:
 * - Si pertenece y no estaba: se agrega.
 * - Si pertenece y ya estaba (edición): se reemplaza in-place.
 * - Si no pertenece (o se reparentó a otro panel): se remueve si estaba.
 */
function reconcileSubPanels(
  subPanels: Panel[],
  mutated: Panel,
  currentPanelId: string,
): Panel[] {
  const belongsToCurrent = mutated.parentId?.id === currentPanelId;
  const existingIndex = subPanels.findIndex((p) => p.id === mutated.id);

  if (belongsToCurrent) {
    if (existingIndex === -1) return [...subPanels, mutated];

    const next = subPanels.slice();
    next[existingIndex] = mutated;
    return next;
  }

  if (existingIndex === -1) return subPanels;
  return subPanels.filter((p) => p.id !== mutated.id);
}

export function panelsReducer(
  state: PanelsState,
  action: PanelsAction,
): PanelsState {
  switch (action.type) {
    case "FETCH_PANELS_START":
      return {
        status: "loading",
      };

    case "FETCH_PANELS_SUCCESS": {
      const incoming = action.payload;
      const currentPanel = incoming[0];
      const isSameCurrentPanel =
        state.status === "panel" && state.currentPanel.id === currentPanel.id;

      return {
        status: "panel",
        currentPanel,
        selectedPanel: isSameCurrentPanel ? state.selectedPanel : undefined,
        // El listener del panel home puede emitir actualizaciones del mismo
        // panel después de cargar los hijos. No debemos vaciarlos en cada
        // emisión; solo se recargan cuando cambia currentPanel.id.
        subPanels: isSameCurrentPanel && state.status === "panel"
          ? state.subPanels
          : [],
        subPanelsLoaded:
          isSameCurrentPanel && state.status === "panel"
            ? state.subPanelsLoaded
            : false,
      };
    }

    case "FETCH_PANELS_ERROR":
      return {
        status: "error",
        error: action.payload,
      };

    case "FETCH_SUBPANELS_SUCCESS": {
      if (state.status !== "panel") return state;

      // Descarta resultados obsoletos: el usuario pudo haber navegado a
      // otro panel mientras esta consulta estaba en vuelo. Es la misma red
      // de seguridad barata que usa la carga automática (con `cancelToken`)
      // y la vía legacy de `addSubPanel` (sin él).
      if (state.currentPanel.id !== action.payload.parentId) return state;

      return {
        ...state,
        subPanels: action.payload.panels,
        subPanelsLoaded: true,
      };
    }

    case "FETCH_SUBPANELS_ERROR":
      return {
        status: "error",
        error: action.payload,
      };

    case "FETCH_ARCHIVED_SUCCESS": {
      if (state.status !== "panel") return state;

      // Descarta resultados obsoletos: el usuario pudo haber navegado a
      // otro panel mientras esta consulta estaba en vuelo. Es la misma red
      // de seguridad barata que usa la carga automática (con `cancelToken`)
      // y la vía legacy de `addSubPanel` (sin él).
      if (state.currentPanel.id !== action.payload.parentId) return state;

      return {
        ...state,
        subPanels: action.payload.panels,
      };
    }

    case "FETCH_ARCHIVED_ERROR":
      return {
        status: "error",
        error: action.payload,
      };

    case "CREATE_PANEL_SUCCESS": {
      if (state.status !== "panel") return state;

      return {
        ...state,
        subPanels: reconcileSubPanels(
          state.subPanels,
          action.payload,
          state.currentPanel.id,
        ),
      };
    }

    case "ARCHIVED": {
      if (state.status !== "panel") return state;

      return {
        ...state,
        subPanels: reconcileSubPanels(
          state.subPanels,
          action.payload,
          state.currentPanel.id,
        ),
      };
    }

    case "ARCHIVED_ERROR":
      return {
        status: "error",
        error: action.payload,
      };

    case "UNARCHIVED": {
      return state;
    }

    case "UNARCHIVED_ERROR":
      return {
        status: "error",
        error: action.payload,
      };

    case "UPDATE_PANEL_SUCCESS": {
      if (state.status !== "panel") return state;

      const updated = action.payload;
      const currentPanel =
        state.currentPanel.id === updated.id ? updated : state.currentPanel;

      return {
        ...state,
        selectedPanel:
          state.selectedPanel?.id === updated.id
            ? updated
            : state.selectedPanel,
        currentPanel,
        subPanels: reconcileSubPanels(
          state.subPanels,
          updated,
          currentPanel.id,
        ),
      };
    }

    case "DELETE_PANEL_SUCCESS": {
      if (state.status !== "panel") return state;

      const deletedId = action.payload;

      // El panel borrado es el que estás viendo (o el seleccionado): no hay
      // forma segura de seguir mostrando este estado, hay que volver a
      // "loading" y dejar que la suscripción al panel home la repueble.
      if (
        state.currentPanel.id === deletedId ||
        state.selectedPanel?.id === deletedId
      ) {
        return { status: "loading" };
      }

      // No era el panel activo: alcanza con sacarlo de subPanels en
      // memoria, sin recargar nada — cero lecturas extra a Firestore.
      return {
        ...state,
        subPanels: state.subPanels.filter((p) => p.id !== deletedId),
      };
    }

    case "DELETE_PANEL_CASCADE_SUCCESS": {
      // Mismo criterio que DELETE_PANEL_SUCCESS: cualquiera de los ids
      // borrados (el panel objetivo o alguno de sus descendientes) pudo ser
      // el currentPanel/selectedPanel — la forma segura de no dejar la UI
      // apuntando a un panel fantasma es volver a "loading" y dejar que la
      // suscripción al panel home la repueble. Si ninguno de los borrados
      // es el panel activo, se filtran en memoria de subPanels.
      if (state.status !== "panel") return state;

      const deletedIds = new Set(action.payload.deletedIds);

      if (
        deletedIds.has(state.currentPanel.id) ||
        (state.selectedPanel && deletedIds.has(state.selectedPanel.id))
      ) {
        return { status: "loading" };
      }

      return {
        ...state,
        subPanels: state.subPanels.filter((p) => !deletedIds.has(p.id)),
      };
    }

    case "DELETE_ARCHIVED_SUCCESS": {
      if (state.status !== "panel") return state;

      const deletedPanels = action.payload;
      const deletedIds = new Set(deletedPanels.map((p) => p.id));

      // El panel borrado es el que estás viendo (o el seleccionado): no hay
      // forma segura de seguir mostrando este estado, hay que volver a
      // "loading" y dejar que la suscripción al panel home la repueble.
      if (
        deletedIds.has(state.currentPanel.id) ||
        (state.selectedPanel && deletedIds.has(state.selectedPanel.id))
      ) {
        return { status: "loading" };
      }

      // No era el panel activo: alcanza con sacarlo de subPanels en
      // memoria, sin recargar nada — cero lecturas extra a Firestore.
      return {
        ...state,
        subPanels: state.subPanels.filter((p) => !deletedIds.has(p.id)),
      };
    }

    case "DELETE_ARCHIVED_ERROR":
      return {
        status: "error",
        error: action.payload,
      };

    case "SELECT_PANEL": {
      // Re-seleccionar el MISMO panel (PanelRoute lo hace cada vez que el
      // loader entrega un objeto nuevo) no cambia `currentPanel.id`, así que
      // el efecto de panelsContext.tsx no vuelve a cargar los hijos: hay que
      // conservarlos, o quedarían vacíos para siempre.
      const isSamePanel =
        state.status === "panel" && state.currentPanel.id === action.payload.id;

      return {
        status: "panel",
        currentPanel: action.payload,
        selectedPanel: undefined,
        // Panel nuevo: los subPanels anteriores ya no son válidos, se
        // recargan vía el efecto de sincronización en panelsContext.tsx.
        subPanels: isSamePanel && state.status === "panel" ? state.subPanels : [],
        subPanelsLoaded:
          isSamePanel && state.status === "panel" ? state.subPanelsLoaded : false,
      };
    }

    case "CLEAR_ERROR":
      return state.status === "error" ? { status: "loading" } : state;

    default:
      return state;
  }
}
