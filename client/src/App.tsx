import MigrationDialog from '#components/MigrationDialog';
import AuthService from '#core/auth/app/auth.service';
import { FirebaseAuthRepository } from '#core/auth/infrastructure/authRepository.firebase';
import { TrpcMigrationRepository } from '#core/auth/infrastructure/migrationRepository.trpc';
import { AuthProvider } from '#core/auth/presentation/context/authContext';
import useAuth from '#core/auth/presentation/hooks/useAuth';
import LoadingPage from '#components/pages/LoadingPage';
import { useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { ThemeProvider } from '#shared/themes/presentation/context/themeContext';
import { FirebaseThemeRepository } from '#shared/themes/infrastructure/themeRepository.firebase';
import { firebaseService } from '#core/appCore/infrastructure/firebase/firebaseConfig';
import { PanelsProvider } from '#features/panels/presentation/context/panelsContext';
import { WidgetsProvider } from '#features/widgets/presentation/context/widgetsContext';
import { FirebasePanelsRepository } from '#features/panels/infrastructure/panelRepository.firebase';
import {
  clearPanelsCache,
  getPanelsCacheKey,
} from '#features/panels/infrastructure/panelsCache';
import { FirebaseWidgetRepository } from '#features/widgets/infrastructure/widgetRepository.firebase';
import { FirebaseScheduleRepository } from '#features/schedule/infrastructure/scheduleRepository.firebase';
import { ScheduleService } from '#features/schedule/app/schedule.service';
import { ScheduleProvider } from '#features/schedule/presentation/context/scheduleContext';
import { PanelsService } from '#features/panels/app/panels.service';
import { WidgetService } from '#features/widgets/app/widget.service';
import { RouterProvider, Navigate, Outlet } from 'react-router-dom';
import { appRouter } from '#core/routing/appRouter';
import LandingPage from '#components/pages/LandingPage';
import useGlobalContext from '#core/globalContext/hooks/useGlobalContext';
import { GlobalContextProvider } from '#core/globalContext/context/globalContext';
import { InvitationService } from '#features/invitations/app/invitation.service';
import { FirebaseInvitationRepository } from '#features/invitations/infrastructure/invitationRepository.firebase';
import { InvitationProvider } from '#features/invitations/presentation/context/invitationContext';
import { FirebaseTaskRepository } from '#features/task/infrastructure/taskRepository.firebase';
import { TasksService } from '#features/task/app/task.service';
import { TasksProvider } from '#features/task/presentation/context/TasksContext';
import { EventsProvider } from '#features/events/presentation/context/eventContext';
import { FirebaseEventRepository } from '#features/events/infrastructure/eventRepository.firebase';
import { EventsService } from '#features/events/app/events.service';
import { FirebaseDirtyNoteRepository } from '#features/dirtyNote/infrastructure/dirtyNoteRepository.firebase';
import { DirtyNoteService } from '#features/dirtyNote/app/DirtyNote.service';
import { DirtyNoteProvider } from '#features/dirtyNote/presentation/context/DirtyNoteContext';
import type { User } from '#core/auth/domain/user.entity';
import { AnnouncerProvider } from '#core/a11y/AnnouncerProvider';
import { PluginRuntimeProvider } from '#features/plugins';
import { resolvePanelOwner } from '#core/globalContext/resolvePanelOwner';
import { usePanelRole } from '#features/invitations/presentation/hooks/usePanelRole';

// import ComposeProviders from "#core/providers/composeProviders";

// thetavlo.com/ es la landing pública; toda la app vive bajo /app/*
// (ver appRouter.tsx: basename: "/app"). Estos son los prefijos que la app
// usaba ANTES de este cambio — alguien con uno de esos links guardado
// (o un correo de invitación viejo) debe seguir llegando a destino, no a
// la landing por error.
const LEGACY_APP_PREFIXES = ['/login', '/home', '/invitation', '/shared'];

function isAppRoute(pathname: string): boolean {
  return pathname === '/app' || pathname.startsWith('/app/');
}

function isLegacyAppPath(pathname: string): boolean {
  return LEGACY_APP_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export default function App() {
  const { pathname, search } = window.location;
  const appRoute = isAppRoute(pathname);

  useEffect(() => {
    if (!appRoute && isLegacyAppPath(pathname)) {
      window.location.replace(`/app${pathname}${search}`);
    }
    // Se ejecuta una sola vez por carga de página — no hay routing de
    // cliente antes de este punto, así que pathname/search no cambian
    // durante la vida de este componente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!appRoute) {
    // Mientras se dispara el redirect de arriba, no mostramos la landing
    // ni por un instante (evita el parpadeo landing -> app).
    if (isLegacyAppPath(pathname)) return <LoadingPage />;
    return <LandingPage />;
  }

  return (
    <>
      <AuthenticatedApp />
    </>
  );
}

export function AuthenticatedApp() {
  const authRepository = useMemo(() => {
    return new FirebaseAuthRepository(firebaseService.auth, firebaseService.firestore);
  }, []);
  const migrationRepository = useMemo(() => new TrpcMigrationRepository(), []);
  const authService = useMemo(() => {
    return new AuthService(authRepository, migrationRepository);
  }, [authRepository, migrationRepository]);

  return (
    <AnnouncerProvider>
      <AuthProvider authService={authService}>
        <AuthenticatedThemeBoundary>
          <RouterProvider router={appRouter} />
        </AuthenticatedThemeBoundary>
      </AuthProvider>
    </AnnouncerProvider>
  );
}

function AuthenticatedThemeBoundary({ children }: { children: ReactNode }) {
  const { state } = useAuth();

  const themeRepository = useMemo(() => {
    return new FirebaseThemeRepository(firebaseService.firestore, () => {
      return state.status === 'authenticated' ? state.user : undefined;
    });
  }, [state]);

  // Keep app usable before auth resolves; ThemeProvider will load persisted config once user exists.
  if (state.status !== 'authenticated') return <>{children}</>;

  return <ThemeProvider themeRepository={themeRepository}>{children}</ThemeProvider>;
}

export function ProtectedLayout() {
  const { state } = useAuth();

  switch (state.status) {
    case 'initializing':
      return <LoadingPage />;

    case 'unauthenticated':
      return <Navigate to="/login" replace />;

    case 'migration-pending':
      return <MigrationDialog />;

    case 'error':
      return <div>{state.error}</div>;

    case 'authenticated':
      return <AuthenticatedLayout user={state.user} />;
  }
}

function AuthenticatedLayout({ user }: { user: User }) {
  const cacheKey = getPanelsCacheKey(user);

  const panelsService = useMemo(() => {
    const repository = new FirebasePanelsRepository(
      firebaseService.firestore,
      () => user
    );
    // TODO [Resolver conflicto en el PanelService]
    // Caché progresiva en memoria: navegar por paneles ya visitados en esta
    // sesión no vuelve a leer Firestore. Ver panelsCache.ts.
    // const cachedRepository = new CachedPanelsRepository(repository, cacheKey);

    return new PanelsService(repository);
  }, [user, cacheKey]);

  // Al cerrar sesión (o cambiar de usuario) este layout se desmonta —
  // limpiamos la caché de ESE usuario para no arrastrar datos viejos si
  // alguien vuelve a loguearse con otra cuenta en la misma pestaña.
  useEffect(() => {
    return () => clearPanelsCache(cacheKey);
  }, [cacheKey]);

  return (
    <PanelsProvider panelsService={panelsService}>
      <GlobalContextProvider>
        <ProviderApp />
      </GlobalContextProvider>
    </PanelsProvider>
  );
}

function ProviderApp() {
  const globalContext = useGlobalContext();
  const globalContextRef = useRef(globalContext);
  globalContextRef.current = globalContext;

  const panelScopeKey =
    globalContext.state.status === 'ready'
      ? `${globalContext.state.state.panel.ownerAccountType ?? ''}:${globalContext.state.state.panel.ownerId ?? ''}:${globalContext.state.state.panel.panelId}:${globalContext.state.state.user.userId}`
      : '';
  const getContext = () => globalContextRef.current;

  const widgetService = useMemo(() => {
    const widgetRepository = new FirebaseWidgetRepository(firebaseService.firestore, getContext);
    return new WidgetService(widgetRepository);
  }, [panelScopeKey]);

  const invitationService = useMemo(() => {
    const invitationRepository = new FirebaseInvitationRepository(
      firebaseService.firestore,
      getContext,
    );
    return new InvitationService(invitationRepository);
  }, [panelScopeKey]);

  const eventService = useMemo(() => {
    const eventRepository = new FirebaseEventRepository(firebaseService.firestore, getContext);
    return new EventsService(eventRepository);
  }, [panelScopeKey]);

  const taskService = useMemo(() => {
    const taskRepository = new FirebaseTaskRepository(firebaseService.firestore, getContext);
    return new TasksService(taskRepository);
  }, [panelScopeKey]);

  const dirtyNoteService = useMemo(() => {
    const dirtyNoteRepository = new FirebaseDirtyNoteRepository(
      firebaseService.firestore,
      getContext,
    );
    return new DirtyNoteService(dirtyNoteRepository);
  }, [panelScopeKey]);

  const scheduleService = useMemo(() => {
    const scheduleRepository = new FirebaseScheduleRepository(
      firebaseService.firestore,
      getContext,
    );
    return new ScheduleService(scheduleRepository);
  }, [panelScopeKey]);

  if (
    globalContext.state.status === 'loading' ||
    !globalContext.state.state.panel.panelId
  ) {
    return <LoadingPage />;
  }

  return (
    <>
      {/*<ExamsProvider> */}
      <ScheduleProvider scheduleService={scheduleService}>
        <WidgetsProvider widgetService={widgetService}>
          <EventsProvider eventsService={eventService}>
            <InvitationProvider invitationService={invitationService}>
              <TasksProvider tasksService={taskService}>
                <DirtyNoteProvider dirtyNoteService={dirtyNoteService}>
                  <PanelPluginRuntime>
                    <Outlet />
                  </PanelPluginRuntime>
                </DirtyNoteProvider>
              </TasksProvider>
            </InvitationProvider>
          </EventsProvider>
        </WidgetsProvider>
      </ScheduleProvider>
      {/* </ExamsProvider> */}
    </>
  );
}

/**
 * Resuelve los plugins instalados del panel activo y registra sus widgets en
 * el widgetRegistry (así aparecen en "Añade un widget" y se pueden renderizar).
 * Un VIEWER del panel compartido los ve en modo solo lectura.
 */
function PanelPluginRuntime({ children }: { children: React.ReactNode }) {
  const globalContext = useGlobalContext();
  const role = usePanelRole();

  if (globalContext.state.status !== 'ready') return <>{children}</>;

  const { accountType, ownerId } = resolvePanelOwner(globalContext);
  const scope = {
    ownerId,
    ownerAccountType: accountType,
    panelId: globalContext.state.state.panel.panelId,
  };

  return (
    <PluginRuntimeProvider scope={scope} readOnly={role === 'viewer'}>
      {children}
    </PluginRuntimeProvider>
  );
}
