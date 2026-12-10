import { ProtectedLayout } from "../../App";
import panelLoader from "./loaders/panel.loader";
import sharedPanelLoader from "./loaders/sharedPanel.loader";
import { lazy, Suspense } from "react";
import LoadingPage from "#components/pages/LoadingPage";
import { skipRevalidateOnRiseToggle } from "./risePath";
import { marketplaceRoutes } from "#features/marketplace/routes/marketplaceRoutes";


const HomePage = lazy(() => import("#components/pages/HomePage"));
const LoginPage = lazy(() => import("#components/pages/LoginPage"));
const OnboardingPage = lazy(() => import("#features/onBoarding/components/pages/OnboardingPage"));
const PanelRoute = lazy(() => import("#components/pages/PanelRoute"));
const ErrorPage = lazy(() => import("#components/pages/error"));
const CommingPage = lazy(() => import("#components/pages/Comming"));
const NotFoundPage = lazy(() => import("#components/pages/NotFoundPage"));
const InvitationGate = lazy(
  () => import("#features/invitations/presentation/pages/InvitationGate"),
);
const LandingPage = lazy(() => import("#components/pages/LandingPage"));

export const routes = [
  {
    path: "/login",
    element: (
      <Suspense fallback={<LoadingPage />}>
        <LoginPage />
      </Suspense>
    ),
  },
  {
    path: "/register",
    element: (
      <Suspense fallback={<LoadingPage />}>
        <OnboardingPage />
      </Suspense>
    ),
  },
  {
    element: <ProtectedLayout />,
    children: [
      {
        path: "/home",
        id: "home",
        errorElement: (
          <Suspense fallback={<LoadingPage />}>
            <ErrorPage />
          </Suspense>
        ),
        children: [
          {
            index: true,
            id: "home-index",
            element: (
              <Suspense fallback={<LoadingPage />}>
                <HomePage />
              </Suspense>
            ),
          },
          {
            // Vista global de calendario (todos los paneles). Todavía no
            // implementada: por ahora es una página estática de "En
            // construcción", no pasa por el loader de paneles.
            path: "calendar",
            id: "home-calendar",
            element: (
              <Suspense fallback={<LoadingPage />}>
                <CommingPage />
              </Suspense>
            ),
          },
          {
            // Captura TODA la cadena "home/:pid[/:pid...][/task[/:tid] |
            // /calendar[/:eid]]" de una sola vez. React Router matchea las
            // rutas estáticas de arriba (index, "calendar") antes que este
            // wildcard, así que el orden en el array no importa.
            //
            // La gramática de la cadena vive en panelPath.ts, no acá — este
            // archivo no necesita cambiar para agregar un nivel más de
            // anidamiento o una vista nueva.
            path: "*",
            id: "panel",
            loader: panelLoader,
            shouldRevalidate: skipRevalidateOnRiseToggle,
            element: (
              <Suspense fallback={<LoadingPage />}>
                <PanelRoute />
              </Suspense>
            ),
            errorElement: (
              <Suspense fallback={<LoadingPage />}>
                <ErrorPage />
              </Suspense>
            ),
          },
        ],
      },
      // /marketplace, /marketplace/templates, /marketplace/plugins y el
      // redirect de /plugins — ver features/marketplace/routes.
      ...marketplaceRoutes,
      {
        // Panel compartido (invitación aceptada o enlace público) — vive en
        // el árbol de OTRO dueño, así que NO cuelga de "/home" (que solo
        // resuelve la cadena del homePanel del usuario actual vía
        // panelLoader). Va como hermano de "/home", no como hijo: sigue
        // protegido por ProtectedLayout, pero es su propia raíz de URL.
        // Reutiliza el mismo <PanelRoute/> porque ambos loaders devuelven
        // el mismo PanelLoaderData.
        path: "/shared/:ownerAccountType/:ownerId/:panelId",
        id: "shared-panel",
        loader: sharedPanelLoader,
        shouldRevalidate: skipRevalidateOnRiseToggle,
        element: (
          <Suspense fallback={<LoadingPage />}>
            <PanelRoute />
          </Suspense>
        ),
        errorElement: (
          <Suspense fallback={<LoadingPage />}>
            <ErrorPage />
          </Suspense>
        ),
      },
    ],
  },
  {
    path: "/",
    element: <LandingPage/>,
  },
  {
    // Única pantalla pública además de /login — ver InvitationGate.tsx:
    // debe poder resolverse SIN sesión (un link privado igual dice "inicia
    // sesión para continuar" en vez de redirigir a ciegas).
    path: "/invitation/:invitationId",
    element: (
      <Suspense fallback={<LoadingPage />}>
        <InvitationGate />
      </Suspense>
    ),
  },
  {
    // 404 real — antes esta ruta devolvía <CommingPage/> ("En construcción"),
    // que ahora es solo para "/home/calendar" (feature futura, no URL rota).
    path: "*",
    id: "not-found",
    element: (
      <Suspense fallback={<LoadingPage />}>
        <NotFoundPage />
      </Suspense>
    ),
  },
];
