import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { forwardRef } from "react";
import type { PanelLoaderData } from "#core/routing/loaders/panel.loader";
import type { Panel } from "#features/panels/domain/panel.entity";
import type { Timestamp } from "firebase/firestore";

const now = {} as Timestamp;

function makePanel(id: string): Panel {
  return {
    id,
    parentId: null,
    name: id,
    color: 200,
    icon: "",
    sharedWith: null,
    createdAt: now,
    updatedAt: now,
  };
}

// ─── Mocks de hooks de contexto — PanelRoute los consume directamente y no
// nos interesa ejercitar sus providers reales acá, solo la lógica propia
// del componente (qué vista monta según data.kind). ────────────────────────

const { selectPanelMock, signOutMock, childPanelsStatus } = vi.hoisted(() => ({
  selectPanelMock: vi.fn(),
  signOutMock: vi.fn(),
  childPanelsStatus: { value: "empty" as "loading" | "empty" | "hasChildren" },
}));

vi.mock("#core/auth/presentation/hooks/useAuth", () => ({
  default: () => ({ signOut: signOutMock }),
}));

vi.mock("#features/panels/presentation/hooks/useChildPanelsStatus", () => ({
  default: () => childPanelsStatus.value,
}));

vi.mock("#components/molecules/panelActions/panelActions", () => ({
  default: ({ parentPanelId }: { parentPanelId?: string }) => (
    <div data-testid="panel-actions">{parentPanelId}</div>
  ),
}));

vi.mock("#features/panels/presentation/hooks/usePanels", () => ({
  default: () => ({ selectPanel: selectPanelMock }),
}));

vi.mock("#features/widgets/presentation/hooks/useWidgets", () => ({
  default: () => ({
    state: { editMode: false, widgets: [] },
    toggleEditMode: vi.fn(),
  }),
}));

vi.mock("#features/task/presentation/hooks/useTask", () => ({
  default: () => ({
    state: {
      status: "task",
      currentTask: [{ id: "task-1", title: "Comprar café" }],
    },
  }),
}));

vi.mock("#core/globalContext/hooks/useGlobalContext", () => ({
  default: () => ({
    state: { status: "ready", state: { user: { userId: "user-1" } } },
  }),
}));

vi.mock("#components/molecules/breadcrumb/breadcrumb", () => ({
  default: () => <nav data-testid="breadcrumb" />,
}));

vi.mock("#features/invitations/presentation/hooks/usePanelRole", () => ({
  usePanelRole: () => "owner",
}));

vi.mock("#features/events/presentation/hooks/useEvents", () => ({
  useEvents: () => ({
    state: {
      status: "events",
      event: [{ id: "evt-1", name: "Reunión de equipo" }],
    },
  }),
}));

// ─── Mocks de componentes visuales — evitan arrastrar íconos/estilos reales,
// el foco del test es el switch de PanelRoute, no estos componentes. ───────

vi.mock("#components/organisms/dashboard/dashboard", () => ({
  Dashboard: () => <div data-testid="dashboard">Dashboard</div>,
}));

vi.mock("#components/organisms/header", () => ({
  Header: forwardRef<HTMLElement>((_props, ref) => (
    <header data-testid="header" ref={ref as React.Ref<HTMLElement>} />
  )),
}));

vi.mock("#components/organisms/panelLocationBar/panelLocationBar", () => ({
  default: () => <div data-testid="panel-location-bar" />,
}));

vi.mock("#components/molecules/toolbar/toolBar", () => ({
  EditModeButton: () => <button>EditMode</button>,
}));

vi.mock("#components/molecules/modal", () => ({
  Modal: ({
    children,
    onClose,
  }: {
    children: React.ReactNode;
    onClose: () => void;
  }) => (
    <div data-testid="modal">
      <button onClick={onClose}>cerrar</button>
      {children}
    </div>
  ),
  ModalHeader: ({ title }: { title: string }) => (
    <h2 data-testid="modal-title">{title}</h2>
  ),
  ModalBody: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

vi.mock("./TaskListPage", () => ({
  default: ({ panel }: { panel: Panel }) => (
    <div data-testid="task-list-page">TaskListPage:{panel.id}</div>
  ),
}));

vi.mock("#features/events/components/pages/CalendarListPage", () => ({
  default: ({ panel }: { panel: Panel }) => (
    <div data-testid="calendar-page">CalendarListPage:{panel.id}</div>
  ),
}));

vi.mock("./LoadingPage", () => ({
  default: () => <div data-testid="loading-page">Loading...</div>,
}));

vi.mock("#features/events/components/pages/CalendarPage", () => ({
  default: () => <div data-testid="calendar-view">Calendar View</div>,
}));

vi.mock("#components/templates/dialog/modShared/addShared", () => ({
  default: () => <div data-testid="add-shared">Add Shared</div>,
}));

// Importado DESPUÉS de los vi.mock — así usa las versiones mockeadas.
const { default: PanelRoute } = await import("./PanelRoute");

function renderWithLoaderData(data: PanelLoaderData) {
  const router = createMemoryRouter(
    [{ path: "/panel", element: <PanelRoute />, loader: () => data }],
    { initialEntries: ["/panel"] },
  );

  return render(<RouterProvider router={router} />);
}

describe("PanelRoute — botones de estado vacío en el dashboard", () => {
  beforeEach(() => {
    childPanelsStatus.value = "empty";
  });

  it("panel sin hijos: muestra Plantillas/Widgets del panel actual", async () => {
    const panel = makePanel("panel-vacio");
    renderWithLoaderData({ kind: "dashboard", panels: [panel], panel });

    await waitFor(() =>
      expect(screen.getByTestId("panel-actions")).toHaveTextContent("panel-vacio"),
    );
  });

  it("panel con hijos: no muestra el grupo de acciones", async () => {
    childPanelsStatus.value = "hasChildren";
    const panel = makePanel("panel-lleno");
    renderWithLoaderData({ kind: "dashboard", panels: [panel], panel });

    await waitFor(() => expect(screen.getByTestId("dashboard")).toBeInTheDocument());
    expect(screen.queryByTestId("panel-actions")).not.toBeInTheDocument();
  });

  it("mientras carga los hijos: no muestra el grupo de acciones", async () => {
    childPanelsStatus.value = "loading";
    const panel = makePanel("panel-cargando");
    renderWithLoaderData({ kind: "dashboard", panels: [panel], panel });

    await waitFor(() => expect(screen.getByTestId("dashboard")).toBeInTheDocument());
    expect(screen.queryByTestId("panel-actions")).not.toBeInTheDocument();
  });

  it("las vistas de tareas/calendario nunca muestran el grupo de acciones", async () => {
    const panel = makePanel("panel-tareas");
    renderWithLoaderData({ kind: "task-list", panels: [panel], panel });

    await waitFor(() => expect(screen.getByTestId("task-list-page")).toBeInTheDocument());
    expect(screen.queryByTestId("panel-actions")).not.toBeInTheDocument();
  });
});

describe("PanelRoute — monta la vista correcta según data.kind", () => {
  it("kind: 'dashboard' → renderiza el Dashboard y selecciona el panel activo", async () => {
    const panel = makePanel("panel-a");
    renderWithLoaderData({ kind: "dashboard", panels: [panel], panel });

    await waitFor(() =>
      expect(screen.getByTestId("dashboard")).toBeInTheDocument(),
    );
    expect(selectPanelMock).toHaveBeenCalledWith(panel);
  });

  it("kind: 'task-list' → renderiza TaskListPage con el último panel de la cadena", async () => {
    const panel = makePanel("panel-b");
    renderWithLoaderData({ kind: "task-list", panels: [panel], panel });

    await waitFor(() =>
      expect(screen.getByTestId("task-list-page")).toHaveTextContent("panel-b"),
    );
  });

  it("kind: 'calendar' → renderiza CalendarListPage con el último panel de la cadena", async () => {
    const panel = makePanel("panel-c");
    renderWithLoaderData({ kind: "calendar", panels: [panel], panel });

    await waitFor(() =>
      expect(screen.getByTestId("calendar-page")).toHaveTextContent("panel-c"),
    );
  });

  it("kind: 'task-detail' → muestra la lista de tareas Y el modal con la tarea encontrada", async () => {
    const panel = makePanel("panel-d");
    renderWithLoaderData({
      kind: "task-detail",
      panels: [panel],
      panel,
      taskId: "task-1",
    });

    await waitFor(() =>
      expect(screen.getByTestId("task-list-page")).toBeInTheDocument(),
    );
    expect(screen.getByTestId("modal")).toBeInTheDocument();
    expect(screen.getByTestId("modal-title")).toHaveTextContent("Comprar café");
  });

  it("kind: 'task-detail' con un taskId inexistente muestra el modal con fallback", async () => {
    const panel = makePanel("panel-e");
    renderWithLoaderData({
      kind: "task-detail",
      panels: [panel],
      panel,
      taskId: "no-existe",
    });

    await waitFor(() =>
      expect(screen.getByTestId("modal-title")).toHaveTextContent("Tarea"),
    );
  });

  it("kind: 'event-detail' → muestra el calendario Y el modal con el evento encontrado", async () => {
    const panel = makePanel("panel-f");
    renderWithLoaderData({
      kind: "event-detail",
      panels: [panel],
      panel,
      eventId: "evt-1",
    });

    await waitFor(() =>
      expect(screen.getByTestId("calendar-page")).toBeInTheDocument(),
    );
    expect(screen.getByTestId("modal-title")).toHaveTextContent(
      "Reunión de equipo",
    );
  });

  it("cerrar el modal de detalle de tarea no rompe el render", async () => {
    const panel = makePanel("panel-g");
    renderWithLoaderData({
      kind: "task-detail",
      panels: [panel],
      panel,
      taskId: "task-1",
    });

    await waitFor(() =>
      expect(screen.getByTestId("modal")).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByText("cerrar"));
    // navigate(-1) en un MemoryRouter sin historial previo no debería tirar.
  });
});
