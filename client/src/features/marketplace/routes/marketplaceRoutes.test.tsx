import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router-dom";

vi.mock("#components/organisms/header", () => ({
  Header: ({ leftContent }: { leftContent?: React.ReactNode }) => (
    <header data-testid="app-header">{leftContent}</header>
  ),
}));

vi.mock("#components/organisms/header/userMenuAction", () => ({
  buildUserMenuAction: () => ({ type: "children", children: null }),
}));

vi.mock("#core/auth/presentation/hooks/useAuth", () => ({
  default: () => ({
    state: { status: "authenticated", user: { id: "u1", isDev: false } },
    signOut: vi.fn(),
  }),
}));

vi.mock("#core/globalContext/hooks/useGlobalContext", () => ({
  default: () => ({
    state: { status: "ready", state: { user: { userId: "user-1" } } },
  }),
}));

vi.mock("#components/pages/LoadingPage", () => ({
  default: () => <div>cargando-página</div>,
}));

vi.mock("#components/pages/error", () => ({
  default: () => <div>pagina-de-error</div>,
}));

vi.mock("#core/routing/useDocumentTitle", () => ({ useDocumentTitle: vi.fn() }));

vi.mock("#features/panels/components/templates/modal/TemplatesContent", () => ({
  default: ({ mode }: { mode: string }) => <div data-testid="templates-content">{mode}</div>,
}));

vi.mock("./../presentation/hooks/useTemplatesParent", () => ({
  default: () => ({ parentPanelId: "home-1", parentChainIds: [] }),
}));

vi.mock("../components/MarketplaceCatalog", () => ({
  MarketplaceCatalog: () => <div data-testid="plugins-catalog" />,
}));

vi.mock("#features/plugins/components/DevPluginsPanel", () => ({
  DevPluginsPanel: () => <div data-testid="dev-plugins-panel" />,
}));

const { marketplaceRoutes } = await import("./marketplaceRoutes");

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="pathname">{location.pathname}</output>;
}

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      ...marketplaceRoutes.map((route) => ({
        ...route,
        element: (
          <>
            {route.element}
            <LocationProbe />
          </>
        ),
      })),
      { path: "*", element: <div>no-encontrado</div> },
    ],
    { initialEntries: [path] },
  );
  return render(<RouterProvider router={router} />);
}

beforeEach(() => {
  document.body.className = "";
});

describe("rutas del marketplace", () => {
  it("/marketplace muestra el resumen con una entrada a cada sección", async () => {
    renderAt("/marketplace");

    expect(await screen.findByRole("heading", { level: 1, name: "Marketplace" })).toBeTruthy();
    const overview = screen.getByRole("heading", { level: 2, name: "Plantillas" }).closest("a");
    expect(overview?.getAttribute("href")).toBe("/marketplace/templates");
    expect(
      screen.getByRole("heading", { level: 2, name: "Plugins" }).closest("a")?.getAttribute("href"),
    ).toBe("/marketplace/plugins");
  });

  it("/marketplace/templates renderiza la página (modo página) dentro del layout", async () => {
    renderAt("/marketplace/templates");

    expect(await screen.findByTestId("templates-content")).toHaveTextContent("page");
    expect(screen.getByTestId("app-header")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Secciones del marketplace" })).toBeTruthy();
  });

  it("/marketplace/plugins renderiza el catálogo en una página sin modal", async () => {
    renderAt("/marketplace/plugins");

    expect(await screen.findByTestId("plugins-catalog")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Plugins" })).toBeTruthy();
    expect(document.querySelector(".modal-overlay")).toBeNull();
    expect(document.body.classList.contains("modal-open")).toBe(false);
  });

  it("las pestañas marcan la activa con aria-current=\"page\"", async () => {
    renderAt("/marketplace/plugins");
    await screen.findByTestId("plugins-catalog");

    const nav = screen.getByRole("navigation", { name: "Secciones del marketplace" });
    expect(nav.querySelector("a[href='/marketplace/plugins']")?.getAttribute("aria-current")).toBe(
      "page",
    );
    expect(
      nav.querySelector("a[href='/marketplace/templates']")?.getAttribute("aria-current"),
    ).toBeNull();
  });

  it("/plugins redirige a /marketplace/plugins", async () => {
    renderAt("/plugins");

    await waitFor(() =>
      expect(screen.getByTestId("pathname").textContent).toBe("/marketplace/plugins"),
    );
    expect(await screen.findByTestId("plugins-catalog")).toBeTruthy();
  });

  it("una sub-ruta desconocida (/marketplace/foo) cae en la ruta comodín (NotFoundPage)", async () => {
    renderAt("/marketplace/foo");

    expect(await screen.findByText("no-encontrado")).toBeTruthy();
    expect(screen.queryByTestId("app-header")).toBeNull();
  });
});
