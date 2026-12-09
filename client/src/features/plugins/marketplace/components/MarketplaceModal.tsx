import { Link } from "react-router-dom";
import { ModalBody, ModalHeader } from "#components/molecules/modal";
import { MarketplaceCatalog } from "./MarketplaceCatalog";

/** Contenido para `ModalPortal`/`Dropdown.Item portalModal` (el `<Modal>` lo pone el portal). */
export function MarketplaceModal({ onClose }: { onClose: () => void }) {
  return (
    <>
      <ModalHeader title="Marketplace" icon="IconPuzzle" onClose={onClose} />
      <ModalBody>
        <Link className="mkt-fullpage-link" to="/plugins" onClick={onClose}>
          Abrir en página completa
        </Link>
        <MarketplaceCatalog embedded installedFirst />
      </ModalBody>
    </>
  );
}