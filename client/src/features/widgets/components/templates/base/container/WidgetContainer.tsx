import { Suspense, useEffect, useRef, useState } from "react";
import { Button } from "#components/atoms/button";
import type {
  Widget,
  WidgetType,
} from "#features/widgets/domain/widget.entity";
import Icon from "#shared/ui/atoms/icons";
import WidgetRenderer from "../renderer/WidgetRenderer";
import { widgetRegistry } from "#features/widgets/infrastructure/widgetDiscovery";
import { getLazyQuickAdd } from "../component/widgetComponentCache";
import { Dropdown } from "#components/molecules/dropdown";

import "./widgetContainer.css";
import useWidgets from "#features/widgets/presentation/hooks/useWidgets";
import ModalPortal from "#components/molecules/modal/portal";
import { DelWidget } from "#features/widgets/components/templates/modWidget/delWidget";
import { usePanelRole } from "#features/invitations/presentation/hooks/usePanelRole";

export default function WidgetContainer({
  type,
  widget,
  editMode,
}: {
  type: WidgetType;
  widget: Widget;
  editMode: boolean;
  onResize?: (layout: Widget["layout"]) => void;
}) {
  const [_search, setSearch] = useState("");
  const [multiSelection, setMultiSelection] = useState(false);

  // Compartir/eliminar son acciones de EDITOR (o dueño) hacia arriba — un
  // VIEWER no debe verlas (Q3: "ambos" — esto es solo la mitad de UX, la
  // barrera real está en firestore.rules + invitations.router.ts).
  const panelRole = usePanelRole();
  const canManage = panelRole === "owner" || panelRole === "editor";

  const { removeWidget } = useWidgets();
  const handleRemoving = async () => {
    removeWidget(widget.id);
  };

  const actionTrigers = {
    iconTrigger: "IconDotsVertical",
    options: [
      {
        label: "Card",
        icon: "IconGrid",
        onClick: () => {},
      },
      {
        label: "List",
        icon: "IconList",
        onClick: () => {},
      },
      {
        label: "Bloquear",
        icon: "IconPin",
        onClick: () => {},
      },
      ...(canManage
        ? [
            {
              label: "Eliminar",
              icon: "IconTrash",
              danger: true,
              onClick: () => {},
              render: (onClose: () => void) => (
                <DelWidget onDelete={handleRemoving} onClose={onClose} />
              ),
              portalModal: true as const,
            },
          ]
        : []),
      {
        label: "Ver archivados",
        icon: "IconArchive",
        onClick: () => {},
      },
      {
        label: "Selección múltiple",
        icon: "IconSquareRoundedCheck",
        onClick: () => setMultiSelection((prev) => !prev),
      },
    ],
  };

  const contentRef = useRef<HTMLDivElement>(null);

  // 🔹 Detectar overflow y aplicar clase (only when content is rendered)
  useEffect(() => {
    if (editMode) return;
    const el = contentRef.current;
    if (!el) return;

    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const hasOverflow = el.scrollHeight > el.clientHeight;
        el.classList.toggle("widget__content-scroll", hasOverflow);
      });
    };

    update();

    const resizeObserver = new ResizeObserver(update);
    resizeObserver.observe(el);

    // DOM changes inside the widget can affect overflow.
    const mutationObserver = new MutationObserver(update);
    mutationObserver.observe(el, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [editMode]);

  // La acción rápida ("+") solo existe para los widgets que la declaran en
  // su propio `*.widget.meta.ts` (hoy: task-list, panels-list). Antes esto
  // se resolvía con un switch que devolvía "Error" para todo lo demás; con
  // el registry, simplemente no hay nada que mostrar.
  const definition = widgetRegistry.get(type);
  const QuickAdd = definition ? getLazyQuickAdd(definition) : undefined;

  if (editMode) {
    return (
      <div className="widget widget--editing">
        <Button
          variant="primary"
          icon="IconTrash"
          iconSize={24}
          title="Eliminar widget"
          aria-label="Eliminar widget"
          onClick={handleRemoving}
          disabled={!canManage || widget.locked}
        />
      </div>
    );
  }

  return (
    <div className="widget" style={{ cursor: editMode ? "grab" : "default" }}>
      <div className="widget__header">
        {/* <div>
          <Icon name={getIconWidgetType(widget.type)} />
        </div> */}
        <div className="widget__header-searchBar">
          <Icon name={"IconSearch"} />
          <input
            type="text"
            placeholder="Búscame"
            onChange={(e) => setSearch(e.target.value)}
            className="widget__header-searchBar-input"
          />
        </div>
        <Button variant="primary" icon="IconFilter2" iconSize={16} />
        <div>
          {editMode && !widget.locked && (
            <Button
              variant="danger"
              onClick={handleRemoving}
              iconSize={16}
              icon="IconTrash"
              className="configButton"
            />
          )}

          <Dropdown
            trigger={
              <Button
                variant="ghost"
                size="sm"
                iconSize={16}
                icon="IconDotsVertical"
                className="configButton"
              />
            }
          >
            {actionTrigers.options.map((option, index) =>
              option.portalModal ? (
                <Dropdown.Item
                  key={index}
                  label={option.label}
                  icon={option.icon}
                  danger={option.danger}
                  render={option.render}
                  portalModal
                />
              ) : (
                <Dropdown.Item
                  key={index}
                  label={option.label}
                  icon={option.icon}
                  danger={option.danger}
                  onClick={option.onClick}
                />
              ),
            )}
          </Dropdown>
        </div>
      </div>

      <div ref={contentRef} className="widget__content">
        <WidgetRenderer
          type={widget.type}
          widgetId={widget.id}
          config={widget.config}
          multiSelection={multiSelection}
        />
        {QuickAdd && (
          <ModalPortal label={type} iconName="IconPlus">
            {(onClose: () => void) => (
              <Suspense fallback={null}>
                <QuickAdd onClose={onClose} />
              </Suspense>
            )}
          </ModalPortal>
        )}
        {/* <div className="widget__content-add">
          <Icon name={"IconPlus"} strokeWidth={2.0} size={32} />
          <div className="widget__content-add-text">
            <span></span>
          </div>
        </div> */}
      </div>
    </div>
  );
}
