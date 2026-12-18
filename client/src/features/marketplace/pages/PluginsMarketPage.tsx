import { useNavigate } from "react-router-dom";
import { ModalOrPage } from "#components/molecules/modal";
import { useDocumentTitle } from "#core/routing/useDocumentTitle";
import { MARKETPLACE_PATHS } from "#core/routing/marketplacePaths";
import useAuth from "#core/auth/presentation/hooks/useAuth";
import { DevPluginsPanel } from "#features/plugins/components/DevPluginsPanel";
import { MarketplaceCatalog } from "../components/MarketplaceCatalog";

/** `/marketplace/plugins` — el catálogo de plugins en una página normal. */
export default function PluginsMarketPage() {
  useDocumentTitle("Marketplace · Plugins");
  const navigate = useNavigate();
  const { state } = useAuth();
  const isDev = state.status === "authenticated" ? state.user.isDev === true : false;

  return (
    <ModalOrPage
      mode="page"
      pageAs="section"
      backLabel="Marketplace"
      title="Plugins"
      icon="IconPuzzle"
      onClose={() => navigate(MARKETPLACE_PATHS.root)}
    >
      <MarketplaceCatalog embedded />
      {isDev && <DevPluginsPanel />}
    </ModalOrPage>
  );
}
