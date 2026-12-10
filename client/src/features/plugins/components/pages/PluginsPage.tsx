import { useNavigate } from "react-router-dom";
import { Header } from "#components/organisms/header";
import { Button } from "#components/atoms/button";
import { buildUserMenuAction } from "#components/organisms/header/userMenuAction";
import { MarketplacePage } from "#features/plugins/marketplace/components/MarketplacePage";
import useAuth from "#core/auth/presentation/hooks/useAuth";
import useGlobalContext from "#core/globalContext/hooks/useGlobalContext";
import { useDocumentTitle } from "#core/routing/useDocumentTitle";
import LoadingPage from "#components/pages/LoadingPage";

/** `/plugins` — vive dentro de ProtectedLayout, así que ya tiene PluginRuntimeProvider. */
export default function PluginsPage() {
  useDocumentTitle("Marketplace");
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const { state } = useGlobalContext();

  if (state.status === "loading") return <LoadingPage />;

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
    </>
  );
}