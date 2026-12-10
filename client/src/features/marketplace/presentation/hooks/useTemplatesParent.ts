import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { isTemplatesPageState } from "#core/routing/marketplacePaths";
import usePanels from "#features/panels/presentation/hooks/usePanels";

export interface TemplatesParent {
  /** `""` mientras se resuelve el panel Home. */
  parentPanelId: string;
  parentChainIds: string[];
}

/**
 * Panel bajo el que `/marketplace/templates` crea el panel nuevo:
 *  1. El que mandó el modal de Plantillas vía `location.state` (misma posición).
 *  2. Si no hay (refresh, enlace directo): el panel Home.
 */
export default function useTemplatesParent(): TemplatesParent {
  const { state: locationState } = useLocation();
  const { state: panelsState, fetchHomePanel } = usePanels();
  const fromModal = isTemplatesPageState(locationState) ? locationState : null;
  const [isHomeRequested, setIsHomeRequested] = useState(false);

  useEffect(() => {
    if (fromModal) return;
    let isActive = true;
    // `fetchHomePanel` reemplaza el panel activo del contexto por el Home;
    // esperar a que termine evita usar el id de un panel anterior.
    void fetchHomePanel().then(() => {
      if (isActive) setIsHomeRequested(true);
    });
    return () => {
      isActive = false;
    };
  }, [fromModal, fetchHomePanel]);

  if (fromModal) {
    return {
      parentPanelId: fromModal.parentPanelId,
      parentChainIds: fromModal.parentChainIds,
    };
  }
  if (isHomeRequested && panelsState.status === "panel") {
    return { parentPanelId: panelsState.currentPanel.id, parentChainIds: [] };
  }
  return { parentPanelId: "", parentChainIds: [] };
}
