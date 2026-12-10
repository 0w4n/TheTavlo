import { useNavigate } from "react-router-dom";
import { MARKETPLACE_PATHS, type TemplatesPageState } from "#core/routing/marketplacePaths";
import TemplatesContent from "./TemplatesContent";

export interface TemplatesModalProps {
  onClose: () => void;
  /** Id del panel actual (en Home, el panel home): el nuevo panel cuelga de él. */
  parentPanelId: string;
  /** Cadena de ids desde home (sin incluir home) hasta el panel actual. */
  parentChainIds: string[];
}

/** Modal de **Plantillas** (botón primario de HomePage y PanelRoute). */
export default function TemplatesModal({
  onClose,
  parentPanelId,
  parentChainIds,
}: TemplatesModalProps) {
  const navigate = useNavigate();

  // Navegar desmonta el modal con su cleanup (scroll lock + foco). El estado
  // de la ruta conserva el panel padre para que la página cree el panel nuevo
  // en el mismo sitio.
  const handleOpenAsPage = () => {
    const state: TemplatesPageState | undefined = parentPanelId
      ? { parentPanelId, parentChainIds }
      : undefined;
    navigate(MARKETPLACE_PATHS.templates, { state });
  };

  return (
    <TemplatesContent
      mode="modal"
      parentPanelId={parentPanelId}
      parentChainIds={parentChainIds}
      onClose={onClose}
      onOpenAsPage={handleOpenAsPage}
    />
  );
}
