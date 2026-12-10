import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ModalOrPage } from "#components/molecules/modal";
import { Button } from "#components/atoms/button";
import useAnnounce from "#core/a11y/useAnnounce";
import { buildPanelPath } from "#core/routing/panelPath";
import usePanelTemplates from "#features/panels/presentation/hooks/usePanelTemplates";
import {
  TEMPLATE_NAME_MAX,
  groupTemplatesByCategory,
  validateTemplateName,
} from "#features/panels/domain/panelTemplate.entity";
import TemplateCard from "./TemplateCard";
import "./templatesModal.css";

export interface TemplatesContentProps {
  /** `modal`: dentro de `<Modal>`. `page`: ruta `/marketplace/templates` (sin overlay). */
  mode: "modal" | "page";
  /** Id del panel padre del panel nuevo. Vacío = aún no se conoce (el botón queda deshabilitado). */
  parentPanelId: string;
  /** Cadena de ids desde home (sin incluir home) hasta el panel padre. */
  parentChainIds: string[];
  /** Modal: cierra el modal. Página: vuelve al resumen del marketplace. */
  onClose: () => void;
  /** Solo modo modal: muestra el botón "Abrir en página completa". */
  onOpenAsPage?: () => void;
  /** Ver `ModalOrPage.pageAs`. */
  pageAs?: "main" | "section";
  /** Ver `ModalOrPage.backLabel`. */
  backLabel?: string;
}

/**
 * Contenido de **Plantillas** compartido por el modal (botón primario de
 * HomePage/PanelRoute) y la página `/marketplace/templates`: solo cambia el
 * marco (`ModalOrPage`).
 */
export default function TemplatesContent({
  mode,
  parentPanelId,
  parentChainIds,
  onClose,
  onOpenAsPage,
  pageAs,
  backLabel,
}: TemplatesContentProps) {
  const navigate = useNavigate();
  const announce = useAnnounce();
  const { templates, status, error, loadTemplates, createPanelFromTemplate } =
    usePanelTemplates();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const groups = useMemo(() => groupTemplatesByCategory(templates), [templates]);
  const selected = templates.find((template) => template.id === selectedId);
  const nameError = nameTouched && name !== "" ? validateTemplateName(name) : null;

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setSubmitError(null);
    // El nombre es opcional: vacío = hereda el de la plantilla.
    setName("");
    setNameTouched(false);
  };

  const handleCreate = async () => {
    if (!selected || submitting || !parentPanelId) return;
    if (name.trim() !== "" && validateTemplateName(name)) {
      setNameTouched(true);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    const result = await createPanelFromTemplate({
      templateId: selected.id,
      parentId: parentPanelId,
      name: name.trim() === "" ? undefined : name.trim(),
    });
    setSubmitting(false);

    if (!result.ok) {
      setSubmitError(result.message);
      return;
    }
    announce(`Panel creado desde la plantilla ${selected.name}`);
    if (mode === "modal") onClose();
    navigate(buildPanelPath([...parentChainIds, result.value.panelId]));
  };

  const footer = (
    <Button
      variant="primary"
      icon="IconPlus"
      iconSize={16}
      label={selected ? "Crear panel" : "Selecciona una plantilla"}
      disabled={!selected || !parentPanelId}
      isLoading={submitting}
      onClick={() => void handleCreate()}
    />
  );

  return (
    <ModalOrPage
      mode={mode}
      title="Plantillas"
      icon="IconTemplate"
      size="lg"
      pageAs={pageAs}
      backLabel={backLabel}
      onClose={onClose}
      onOpenAsPage={onOpenAsPage}
      footer={footer}
    >
      <div className="templates-modal">
        {status === "loading" && <p role="status">Cargando plantillas…</p>}

        {status === "error" && (
          <p role="alert" className="templates-modal__error">
            {error ?? "No se pudieron cargar las plantillas."}{" "}
            <Button variant="ghost" size="sm" label="Reintentar" onClick={() => void loadTemplates()} />
          </p>
        )}

        {status === "ready" && templates.length === 0 && (
          <p className="templates-modal__empty">
            Aún no tienes plantillas. Abre un panel y usa el menú <strong>⋮</strong> del
            breadcrumb → <em>Convertirlo en plantilla</em>.
          </p>
        )}

        {groups.map((group) => (
          <section key={group.category} aria-label={`Categoría ${group.category}`}>
            <h3 className="templates-modal__category">{group.category}</h3>
            <ul className="templates-modal__list">
              {group.templates.map((template) => (
                <li key={template.id}>
                  <TemplateCard
                    template={template}
                    isSelected={template.id === selectedId}
                    onSelect={handleSelect}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}

        {selected && (
          <div className="templates-modal__name">
            <label htmlFor="template-panel-name">Nombre del nuevo panel (opcional)</label>
            <input
              id="template-panel-name"
              type="text"
              value={name}
              maxLength={TEMPLATE_NAME_MAX}
              placeholder={selected.name}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? "template-panel-name-error" : undefined}
              onChange={(event) => setName(event.target.value)}
              onBlur={() => setNameTouched(true)}
            />
            {nameError && (
              <span id="template-panel-name-error" role="alert" className="templates-modal__error">
                {nameError}
              </span>
            )}
          </div>
        )}

        {submitError && (
          <p role="alert" className="templates-modal__error">
            {submitError}
          </p>
        )}
      </div>
    </ModalOrPage>
  );
}
