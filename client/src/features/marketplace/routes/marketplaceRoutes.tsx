import { lazy, Suspense } from "react";
import { Navigate, type RouteObject } from "react-router-dom";
import LoadingPage from "#components/pages/LoadingPage";
import { LEGACY_PLUGINS_PATH, MARKETPLACE_PATHS } from "#core/routing/marketplacePaths";

const ErrorPage = lazy(() => import("#components/pages/error"));
const MarketplaceLayout = lazy(() => import("../components/MarketplaceLayout"));
const MarketplacePage = lazy(() => import("../pages/MarketplacePage"));
const TemplatesMarketPage = lazy(() => import("../pages/TemplatesMarketPage"));
const PluginsMarketPage = lazy(() => import("../pages/PluginsMarketPage"));

const withSuspense = (element: React.ReactNode) => (
  <Suspense fallback={<LoadingPage />}>{element}</Suspense>
);

const errorElement = withSuspense(<ErrorPage />);

/**
 * Rutas del marketplace, para registrarlas dentro de `ProtectedLayout`
 * (`core/routing/routes.tsx`). Cualquier sub-ruta no declarada
 * (`/marketplace/foo`) cae en la ruta comodín y muestra `NotFoundPage`.
 */
export const marketplaceRoutes: RouteObject[] = [
  {
    path: MARKETPLACE_PATHS.root,
    id: "marketplace",
    element: withSuspense(<MarketplaceLayout />),
    errorElement,
    children: [
      { index: true, element: withSuspense(<MarketplacePage />) },
      {
        path: "templates",
        id: "marketplace-templates",
        element: withSuspense(<TemplatesMarketPage />),
      },
      {
        path: "plugins",
        id: "marketplace-plugins",
        element: withSuspense(<PluginsMarketPage />),
      },
    ],
  },
  {
    // Enlaces antiguos (/plugins) siguen funcionando.
    path: LEGACY_PLUGINS_PATH,
    id: "plugins",
    element: <Navigate to={MARKETPLACE_PATHS.plugins} replace />,
  },
];
