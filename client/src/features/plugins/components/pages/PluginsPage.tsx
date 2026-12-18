import { useNavigate } from "react-router-dom";
import { Header } from "#components/organisms/header";
import { Button } from "#components/atoms/button";
import { buildUserMenuAction } from "#components/organisms/header/userMenuAction";
import { MarketplacePage } from "#features/plugins/marketplace/components/MarketplacePage";
import useAuth from "#core/auth/presentation/hooks/useAuth";
import useGlobalContext from "#core/globalContext/hooks/useGlobalContext";
import { useDocumentTitle } from "#core/routing/useDocumentTitle";
import LoadingPage from "#components/pages/LoadingPage";
import { DevPluginsPanel } from "../DevPluginsPanel";

/** `/plugins` — vive dentro de ProtectedLayout, así que ya tiene PluginRuntimeProvider. */
export default function PluginsPage() {
  useDocumentTitle("Marketplace");
  const navigate = useNavigate();
  const { state: authState, signOut } = useAuth();
  const { state } = useGlobalContext();

  if (state.status === "loading" || authState.status === "initializing") return <LoadingPage />;
  const isDev = authState.status === "authenticated" ? authState.user.isDev === true : false;

  return (
    <>
      <Header
        leftContent={
          <Button variant="ghost" icon="IconArrowLeft" label="Volver" onClick={() => navigate("/home")} />
        }
        actions={[
          buildUserMenuAction({
            userId: state.state.user.userId,
            onSignOut: signOut,
            includeMarketplace: false, // ya estás en el marketplace
          }),
        ]}
      />
      <MarketplacePage />
      {isDev && <DevPluginsPanel />}
    </>
  );
}