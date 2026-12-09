import { Header } from '#components/organisms/header';
import useWidgets from '#features/widgets/presentation/hooks/useWidgets';
import { Dashboard } from '#components/organisms/dashboard/dashboard';
import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EditModeButton } from '#components/molecules/toolbar/toolBar';
import useAuth from '#core/auth/presentation/hooks/useAuth';
import { RiseStoriesHost, useRiseRoute } from '#features/rise';
import { Modal, ModalHeader, ModalBody } from '#components/molecules/modal';
import { useDocumentTitle } from '#core/routing/useDocumentTitle';
import { useOnBoardingBootstrap } from '#features/onBoarding/presentation/hooks/useOnBoardingBootstrap';
import { buildUserMenuAction } from '#components/organisms/header/userMenuAction';
import usePanels from '#features/panels/presentation/hooks/usePanels';
import LoadingPage from './LoadingPage';
import useGlobalContext from '#core/globalContext/hooks/useGlobalContext';
import PanelActionButtons from '#components/molecules/panelActions/panelActions';
import useChildPanelsStatus from '#features/panels/presentation/hooks/useChildPanelsStatus';

export default function HomePage() {
  useDocumentTitle('Inicio');
  const { fetchHomePanel } = usePanels();

  useEffect(() => {
    void fetchHomePanel();
  }, [fetchHomePanel]);

  // Si la persona vino de /register, esto personaliza el panel home,
  // agrega el widget elegido y crea la primera tarea (si cargó una). No hace
  // nada si no hay un plan pendiente — ver useOnBoardingBootstrap.ts.
  useOnBoardingBootstrap();

  // Rise se abre desde su widget del dashboard (?rise). Home → sin rootPanelId = todos los paneles.
  const rise = useRiseRoute();

  return (
    <>
      <NeedsPanelModal />
      <InvalidPanelNotice />
      <HomePageComponent />
      {/* Overlay a pantalla completa; el dashboard sigue montado debajo. */}
      {rise.isOpen && <RiseStoriesHost onClose={rise.close} />}
    </>
  );
}

/**
 * Red de seguridad para URLs como "/home/task" que no existen como página
 * real (las tareas siempre pertenecen a un panel). `panel.loader.ts`
 * redirige acá con `?openModal=...` en vez de dejar navegar a esa ruta.
 * En el flujo normal esto nunca debería dispararse — la navegación real
 * pasa por `useOpenTaskList`, que ni siquiera intenta ir ahí.
 */
function NeedsPanelModal() {
  const [searchParams, setSearchParams] = useSearchParams();
  const openModal = searchParams.get('openModal');

  if (!openModal) return null;

  const close = () => {
    searchParams.delete('openModal');
    setSearchParams(searchParams, { replace: true });
  };

  return (
    <Modal onClose={close}>
      <ModalHeader title="Elegí un panel" onClose={close} />
      <ModalBody>
        <p>
          Las tareas y el calendario pertenecen a un panel. Elegí uno desde el
          dashboard para verlas.
        </p>
      </ModalBody>
    </Modal>
  );
}

/**
 * `panel.loader.ts` redirige acá con `?invalidPanel=1` cuando la cadena de
 * `:pid` de la URL no existe o no respeta la jerarquía real de paneles
 * (alguien la escribió a mano, o un panel fue borrado mientras la tenía
 * abierta). Nunca es un error de la app — solo avisamos y volvemos al
 * dashboard limpio.
 */
function InvalidPanelNotice() {
  const [searchParams, setSearchParams] = useSearchParams();
  const invalidPanel = searchParams.get('invalidPanel');

  if (!invalidPanel) return null;

  const close = () => {
    searchParams.delete('invalidPanel');
    setSearchParams(searchParams, { replace: true });
  };

  return (
    <Modal onClose={close}>
      <ModalHeader title="Ese panel ya no existe" onClose={close} />
      <ModalBody>
        <p>
          El enlace que abriste apunta a un panel que fue eliminado o movido. Te
          trajimos de vuelta al dashboard.
        </p>
      </ModalBody>
    </Modal>
  );
}

function HomePageComponent() {
  const { signOut } = useAuth();
  const { state } = useGlobalContext();
  // Antes del return temprano para respetar el orden de hooks.
  const childPanelsStatus = useChildPanelsStatus();

  if (state.status === 'loading') {
    console.log('LoadingPage for Blobatar');
    return <LoadingPage />;
  }

  // const { config, isDark, setMode } = useTheme();
  const { state: widgetsState, toggleEditMode } = useWidgets();

  // function toggleTheme() {
  //   if (config.mode === "system") {
  //     setMode(isDark ? "light" : "dark");
  //   } else {
  //     setMode(config.mode === "light" ? "dark" : "light");
  //   }
  // }

  return (
    <>
      <Header
        actions={[
          {
            type: 'children',
            children: (
              <EditModeButton
                editMode={widgetsState.editMode}
                onToggle={toggleEditMode}
              />
            ),
          },
          buildUserMenuAction({
            userId: state.state.user.userId,
            onSignOut: signOut,
            extraOptions: [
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
        ]}
      />
      {/* <PluginRuntimeProvider scope={{ ownerId, ownerAccountType, panelId }} readOnly={role === "viewer"} onToast={showToast}> */}
      {/* Solo si Home no tiene paneles hijos (y ya terminó de cargarlos).
          Primario → modal de Plantillas · secundario → modal de Widgets. */}
      {childPanelsStatus === 'empty' && <PanelActionButtons parentChainIds={[]} />}
      <Dashboard widgetState={widgetsState} />
      {/* </PluginRuntimeProvider> */}
    </>
  );
}
