import { useEffect, useMemo, useRef } from 'react';
import { useLoaderData, useNavigate } from 'react-router-dom';
import type { Panel } from '#features/panels/domain/panel.entity';
import type { PanelLoaderData } from '#core/routing/loaders/panel.loader';
import useAuth from '#core/auth/presentation/hooks/useAuth';
import usePanels from '#features/panels/presentation/hooks/usePanels';
import useWidgets from '#features/widgets/presentation/hooks/useWidgets';
import useTasks from '#features/task/presentation/hooks/useTask';
import { useEvents } from '#features/events/presentation/hooks/useEvents';
import { Dashboard } from '#components/organisms/dashboard/dashboard';
import { Header } from '#components/organisms/header';
import PanelLocationBar from '#components/organisms/panelLocationBar/panelLocationBar';
import { EditModeButton } from '#components/molecules/toolbar/toolBar';
import { Modal, ModalHeader, ModalBody } from '#components/molecules/modal';
import TaskListPage from './TaskListPage';
import CalendarListPage from '#features/events/components/pages/CalendarListPage';
import LoadingPage from './LoadingPage';
import AddShared from '#components/templates/dialog/modShared/addShared';
import Breadcrumb from '#components/molecules/breadcrumb/breadcrumb';
import { buildUserMenuAction } from '#components/organisms/header/userMenuAction';
import useGlobalContext from '#core/globalContext/hooks/useGlobalContext';
import { usePanelRole } from '#features/invitations/presentation/hooks/usePanelRole';
import { RiseStoriesHost, useRiseRoute } from '#features/rise';
import PanelActionButtons from '#components/molecules/panelActions/panelActions';
import useChildPanelsStatus from '#features/panels/presentation/hooks/useChildPanelsStatus';

/**
 * Único componente para toda la cadena `home/:pid[/:pid...]`. Antes había
 * una PanelsPage por cada combinación de rutas; ahora hay un solo switch
 * sobre `data.kind`, que viene ya resuelto por el loader.
 */
export default function PanelRoute() {
  const data = useLoaderData() as PanelLoaderData;
  const { selectPanel } = usePanels();
  const { state: globalState } = useGlobalContext();
  const rise = useRiseRoute();

  // El panel "activo" (widgets, tareas, eventos) es siempre el último de la
  // cadena — nunca uno intermedio.
  useEffect(() => {
    console.log(data.panel, 'seleccionando panel en PanelRoute');
    selectPanel(data.panel);
  }, [data.panel, selectPanel]);

  // Rise (widget del dashboard o `?rise`) solo agrega paneles PROPIOS (el
  // backend no recorre los compartidos).
  const userId =
    globalState.status === 'ready' ? globalState.state.user.userId : null;
  const canRise =
    userId !== null && (!data.panel.ownerId || data.panel.ownerId === userId);

  return (
    <>
      <PanelView data={data} />
      {/* ?rise desde un panel → ese panel + todos sus descendientes. */}
      {canRise && rise.isOpen && (
        <RiseStoriesHost rootPanelId={data.panel.id} onClose={rise.close} />
      )}
    </>
  );
}

function PanelView({ data }: { data: PanelLoaderData }) {
  switch (data.kind) {
    case 'dashboard':
      return (
        <PanelDashboard
          panel={data.panel}
          panels={data.panels}
        />
      );
    case 'task-list':
      return (
        <PanelChrome
          panel={data.panel}
          panels={data.panels}
          viewLabel="Tareas"
          viewIcon="IconChecklist"
        >
          <TaskListPage panel={data.panel} />
        </PanelChrome>
      );
    case 'task-detail':
      return (
        <PanelChrome
          panel={data.panel}
          panels={data.panels}
          viewLabel="Tareas"
          viewIcon="IconChecklist"
        >
          <TaskListPage panel={data.panel} />
          <TaskDetailModal taskId={data.taskId} />
        </PanelChrome>
      );
    case 'calendar':
      return (
        <PanelChrome
          panel={data.panel}
          panels={data.panels}
          viewLabel="Calendario"
          viewIcon="IconCalendarEvent"
        >
          <CalendarListPage panel={data.panel} />
        </PanelChrome>
      );
    case 'event-detail':
      return (
        <PanelChrome
          panel={data.panel}
          panels={data.panels}
          viewLabel="Calendario"
          viewIcon="IconCalendarEvent"
        >
          <CalendarListPage panel={data.panel} />
          <EventDetailModal eventId={data.eventId} />
        </PanelChrome>
      );
  }
}

/** Dashboard de widgets — el mismo componente que usaba HomePage/PanelsPage. */
function PanelDashboard({
  panel,
  panels,
}: {
  panel: Panel;
  panels: Panel[];
}) {
  const { signOut } = useAuth();
  const { state: widgetsState, toggleEditMode } = useWidgets();
  const childPanelsStatus = useChildPanelsStatus(panel.id);

  return (
    <>
      <PanelHeader
        panel={panel}
        panels={panels}
        onSignOut={signOut}
        leftAction={
          <EditModeButton
            editMode={widgetsState.editMode}
            onToggle={toggleEditMode}
          />
        }
      />
      {/* Solo si el panel no tiene paneles hijos (y ya terminó de cargarlos).
          Primario → modal de Plantillas · secundario → modal de Widgets. */}
      {childPanelsStatus === 'empty' && (
        <PanelActionButtons
          parentPanelId={panel.id}
          parentChainIds={panels.slice(1).map((p) => p.id)}
        />
      )}
      <Dashboard widgetState={widgetsState} />
    </>
  );
}

/** Header + wrapper común para las vistas de task-list/calendar (y sus detalles). */
function PanelChrome({
  panel,
  panels,
  viewLabel,
  viewIcon,
  children,
}: {
  panel: Panel;
  panels: Panel[];
  viewLabel?: string;
  viewIcon?: string;
  children: React.ReactNode;
}) {
  const { signOut } = useAuth();
  return (
    <>
      <PanelHeader
        panel={panel}
        panels={panels}
        viewLabel={viewLabel}
        viewIcon={viewIcon}
        onSignOut={signOut}
      />
      <PanelLocationBar panels={panels} viewLabel={viewLabel} />
      {children}
    </>
  );
}

function PanelHeader({
  panel,
  panels,
  viewLabel,
  viewIcon,
  onSignOut,
  leftAction,
}: {
  panel: Panel;
  /** Cadena [home, ..., panel actual] — alimenta el breadcrumb del header. */
  panels: Panel[];
  viewLabel?: string;
  viewIcon?: string;
  onSignOut: () => void;
  /** Ej. el botón de modo edición — solo tiene sentido en el dashboard de widgets. */
  leftAction?: React.ReactNode;
}) {
  const headerRef = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const { state: globalState } = useGlobalContext();
  // Solo dueño/editor pueden compartir (Q3 + assertCanManageSharing en el
  // backend) — un VIEWER ni siquiera debería ver la opción.
  const panelRole = usePanelRole();
  const canShare = panelRole === 'owner' || panelRole === 'editor';
  const userId =
    globalState.status === 'ready' ? globalState.state.user.userId : '';

  useEffect(() => {
    if (panelRole === 'unknown') navigate('/home', { replace: true });
  }, [navigate, panelRole]);

  useEffect(() => {
    headerRef.current?.style.setProperty(
      'background-color',
      `hsl(${panel.color}, 100%, 20%)`
    );
  }, [panel.color]);

  // Mismo header que Home: modo edición + avatar con dropdown. Las opciones
  // de compartir viven dentro de ese dropdown, antes de Marketplace/Ajustes.
  const actions = useMemo(
    () => [
      ...(leftAction ? [{ type: 'children' as const, children: leftAction }] : []),
      buildUserMenuAction({
        userId,
        onSignOut,
        extraOptions: canShare
          ? [
              {
                icon: 'IconMail',
                label: 'Invitar por correo',
                portalModal: true as const,
                render: (onClose: () => void) => (
                  <AddShared type="private" onClose={onClose} />
                ),
              },
              {
                icon: 'IconLink',
                label: 'Copiar enlace público',
                portalModal: true as const,
                render: (onClose: () => void) => (
                  <AddShared type="public" onClose={onClose} />
                ),
              },
              {
                icon: 'file-text',
                label: 'Docs',
                onClick: () => {
                  window.location.assign(`${URL}/docs`);
                },
              },
              {
                icon: 'help-circle',
                label: 'Help',
                onClick: () => {
                  window.location.assign(`${URL}/help`);
                },
              },
            ]
          : [
              {
                icon: 'file-text',
                label: 'Docs',
                onClick: () => {
                  window.location.assign(`${URL}/docs`);
                },
              },
              {
                icon: 'help-circle',
                label: 'Help',
                onClick: () => {
                  window.location.assign(`${URL}/help`);
                },
              },
            ],
      }),
    ],
    [leftAction, userId, onSignOut, canShare],
  );

  return (
    <Header
      leftContent={
        <Breadcrumb
          panels={panels}
          currentLabel={viewLabel}
          currentIcon={viewIcon}
          canConvertToTemplate={panelRole === 'owner'}
        />
      }
      actions={actions}
    />
  );
}

/**
 * "/task/:tid" — se pinta encima de la lista de tareas, nunca reemplaza la
 * página. Implementación mínima: solo muestra el título.
 */
function TaskDetailModal({ taskId }: { taskId: string }) {
  // Cerrar el modal = volver a la URL de la lista (quitar el /task/:tid final).
  const navigate = useNavigate();
  const close = () => navigate(-1);

  const { state } = useTasks();

  if (state.status !== 'task') {
    return <LoadingPage />;
  }

  const task = state.currentTask.find((t) => t.id === taskId);

  return (
    <Modal onClose={close}>
      <ModalHeader title={task ? task.title : 'Tarea'} onClose={close} />
      <ModalBody>
        {task ? <p>{task.title}</p> : <p>No se encontró la tarea.</p>}
      </ModalBody>
    </Modal>
  );
}

/**
 * "/calendar/:eid" — mismo criterio que TaskDetailModal.
 */
function EventDetailModal({ eventId }: { eventId: string }) {
  const navigate = useNavigate();
  const close = () => navigate(-1);

  const { state } = useEvents();
  if (state.status !== 'events') {
    return <LoadingPage />;
  }
  const event = state.event.find((e) => e.id === eventId);

  return (
    <Modal onClose={close}>
      <ModalHeader title={event ? event.name : 'Evento'} onClose={close} />
      <ModalBody>
        {event ? <p>{event.name}</p> : <p>No se encontró el evento.</p>}
      </ModalBody>
    </Modal>
  );
}
