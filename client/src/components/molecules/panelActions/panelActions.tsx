import { useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "#components/atoms/button";
import TemplatesModal from "#features/panels/components/templates/modal/TemplatesModal";
import WidgetsModal from "#features/widgets/components/templates/modWidget/WidgetsModal";
import useWidgets from "#features/widgets/presentation/hooks/useWidgets";
import useGlobalContext from "#core/globalContext/hooks/useGlobalContext";
import "./panelActions.css";

export interface PanelActionButtonsProps {
  /** Cadena de ids desde home (sin incluirlo) hasta el panel actual. En Home: `[]`. */
  parentChainIds: string[];
  /** Id explícito del panel actual; si se omite se toma del GlobalContext (Home). */
  parentPanelId?: string;
}

type OpenModal = "templates" | "widgets" | null;

/**
 * Botones de acción del panel (HomePage y PanelRoute):
 *  - primario   → modal de **Plantillas** (recibe el foco al montarse)
 *  - secundario → modal de **Widgets**
 *
 * Es el estado vacío del panel: el padre decide si se monta (solo cuando el
 * panel no tiene paneles hijos — ver `useChildPanelsStatus`); aquí no se
 * consulta ningún dato.
 */
export default function PanelActionButtons({
  parentChainIds,
  parentPanelId,
}: PanelActionButtonsProps) {
  const [open, setOpen] = useState<OpenModal>(null);
  // No robar el foco si ya hay un modal abierto cuando se monta el grupo
  // (p. ej. el aviso de "panel inválido"): su focus trap debe conservarlo.
  const [shouldAutoFocus] = useState(
    () => document.querySelector("[data-modal-portal]") === null,
  );
  const { addWidget } = useWidgets();
  const { state } = useGlobalContext();
  const panelId =
    parentPanelId ?? (state.status === "ready" ? state.state.panel.panelId : "");
  const close = () => setOpen(null);

  return (
    <>
      <div className="panel-actions" role="group" aria-label="Acciones del panel">
        <Button
          variant="primary"
          icon="IconTemplate"
          iconSize={16}
          label="Plantillas"
          // eslint-disable-next-line jsx-a11y/no-autofocus -- estado vacío: la acción principal debe quedar a un Tab/Enter de distancia
          autoFocus={shouldAutoFocus}
          disabled={!panelId}
          onClick={() => setOpen("templates")}
        />
        <Button
          variant="secondary"
          icon="IconLayoutGridAdd"
          iconSize={16}
          label="Widgets"
          onClick={() => setOpen("widgets")}
        />
      </div>

      {open === "templates" &&
        createPortal(
          <TemplatesModal
            onClose={close}
            parentPanelId={panelId}
            parentChainIds={parentChainIds}
          />,
          document.body,
        )}
      {open === "widgets" &&
        createPortal(
          <WidgetsModal onClose={close} onAddWidget={addWidget} />,
          document.body,
        )}
    </>
  );
}
