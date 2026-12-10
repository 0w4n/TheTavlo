import { useNavigate } from "react-router-dom";
import { ModalBody, ModalHeader } from "#components/molecules/modal";
import { MARKETPLACE_PATHS } from "#core/routing/marketplacePaths";
import { MarketplaceCatalog } from "./MarketplaceCatalog";

/** Contenido para `ModalPortal`/`Dropdown.Item portalModal` (el `<Modal>` lo pone el portal). */
export function MarketplaceModal({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();

  return (
    <>
      <ModalHeader
        title="Marketplace"
        icon="IconPuzzle"
        onClose={onClose}
        onOpenAsPage={() => navigate(MARKETPLACE_PATHS.plugins)}
      />
      <ModalBody>
        <MarketplaceCatalog embedded installedFirst />
      </ModalBody>
    </>
  );
}
