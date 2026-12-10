import { useNavigate } from "react-router-dom";
import TemplatesContent from "#features/panels/components/templates/modal/TemplatesContent";
import { useDocumentTitle } from "#core/routing/useDocumentTitle";
import { MARKETPLACE_PATHS } from "#core/routing/marketplacePaths";
import useTemplatesParent from "../presentation/hooks/useTemplatesParent";

/** `/marketplace/templates` — el mismo contenido del modal de Plantillas, sin overlay. */
export default function TemplatesMarketPage() {
  useDocumentTitle("Marketplace · Plantillas");
  const navigate = useNavigate();
  const { parentPanelId, parentChainIds } = useTemplatesParent();

  return (
    <TemplatesContent
      mode="page"
      pageAs="section"
      backLabel="Marketplace"
      parentPanelId={parentPanelId}
      parentChainIds={parentChainIds}
      onClose={() => navigate(MARKETPLACE_PATHS.root)}
    />
  );
}
