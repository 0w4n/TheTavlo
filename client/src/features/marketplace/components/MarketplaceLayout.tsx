import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Header } from "#components/organisms/header";
import { Button } from "#components/atoms/button";
import { buildUserMenuAction } from "#components/organisms/header/userMenuAction";
import LoadingPage from "#components/pages/LoadingPage";
import useAuth from "#core/auth/presentation/hooks/useAuth";
import useGlobalContext from "#core/globalContext/hooks/useGlobalContext";
import { MARKETPLACE_PATHS } from "#core/routing/marketplacePaths";
import "./marketplaceLayout.css";

const TABS = [
  { to: MARKETPLACE_PATHS.templates, label: "Plantillas" },
  { to: MARKETPLACE_PATHS.plugins, label: "Plugins" },
] as const;

/**
 * Marco compartido de `/marketplace/*`: header de la app + navegación de dos
 * pestañas (Plantillas | Plugins). Vive dentro de ProtectedLayout, así que ya
 * tiene `PluginRuntimeProvider`. Cada página fija su propio título de documento.
 */
export default function MarketplaceLayout() {
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const { state } = useGlobalContext();

  if (state.status === "loading") return <LoadingPage />;

  return (
    <>
      <Header
        leftContent={
          <Button
            variant="ghost"
            icon="IconArrowLeft"
            label="Volver"
            onClick={() => navigate("/home")}
          />
        }
        actions={[
          buildUserMenuAction({
            userId: state.state.user.userId,
            onSignOut: signOut,
            includeMarketplace: false, // ya estás en el marketplace
          }),
        ]}
      />

      <nav className="mkt-tabs" aria-label="Secciones del marketplace">
        <ul className="mkt-tabs__list">
          {TABS.map((tab) => (
            // NavLink añade aria-current="page" al enlace de la ruta activa.
            <li key={tab.to}>
              <NavLink to={tab.to} className="mkt-tabs__link">
                {tab.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <main className="mkt-main">
        <Outlet />
      </main>
    </>
  );
}
