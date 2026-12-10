import { useId, useState } from "react";
import { Modal } from "#components/molecules/modal";
import { Button } from "#components/atoms/button";
import useAnnounce from "#core/a11y/useAnnounce";
import usePanelTemplates from "#features/panels/presentation/hooks/usePanelTemplates";
import type { Panel } from "#features/panels/domain/panel.entity";
import {
  DEFAULT_TEMPLATE_CATEGORY,
  TEMPLATE_CATEGORY_MAX,
  TEMPLATE_DESCRIPTION_MAX,
  TEMPLATE_NAME_MAX,
  validateTemplateCategory,
  validateTemplateDescription,
  validateTemplateName,
} from "#features/panels/domain/panelTemplate.entity";
import "./templatesModal.css";

export interface ConvertToTemplateDialogProps {
  panel: Panel;
  onClose: () => void;
}

/**
 * Contenido del diálogo "Convertirlo en plantilla". Se monta dentro de un
 * `Modal` (lo aporta `Dropdown.Item portalModal`), igual que `AddWidget`.
 */
export default function ConvertToTemplateDialog({
  panel,
  onClose,
}: ConvertToTemplateDialogProps) {
  const announce = useAnnounce();
  const { convertPanelToTemplate } = usePanelTemplates();
  const ids = { name: useId(), category: useId(), description: useId() };

  const [name, setName] = useState(panel.name);
  const [category, setCategory] = useState(DEFAULT_TEMPLATE_CATEGORY);
  const [description, setDescription] = useState("");
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const nameError = touched ? validateTemplateName(name) : null;
  const categoryError = touched ? validateTemplateCategory(category) : null;
  const descriptionError = touched ? validateTemplateDescription(description) : null;

  const handleSave = async () => {
    setTouched(true);
    if (
      validateTemplateName(name) ||
      validateTemplateCategory(category) ||
      validateTemplateDescription(description)
    ) {
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    const result = await convertPanelToTemplate({
      panelId: panel.id,
      name,
      category: category.trim() === "" ? DEFAULT_TEMPLATE_CATEGORY : category,
      description,
    });
    setSubmitting(false);

    if (!result.ok) {
      setSubmitError(result.message); // p. ej. nombre duplicado en la categoría
      return;
    }
    announce(`Plantilla ${result.value.name} guardada`);
    setSaved(true);
  };

  return (
    <>
      <Modal.Header title="Convertirlo en plantilla" icon="IconTemplate" onClose={onClose} />

      <Modal.Body>
        {saved ? (
          <p role="status">
            Plantilla guardada. Ya aparece en el modal de <strong>Plantillas</strong>.
          </p>
        ) : (
          <div className="templates-modal">
            <div className="templates-modal__name">
              <label htmlFor={ids.name}>Nombre</label>
              <input
                id={ids.name}
                type="text"
                value={name}
                maxLength={TEMPLATE_NAME_MAX}
                aria-required="true"
                aria-invalid={nameError ? true : undefined}
                onChange={(event) => setName(event.target.value)}
              />
              {nameError && <span role="alert" className="templates-modal__error">{nameError}</span>}
            </div>

            <div className="templates-modal__name">
              <label htmlFor={ids.category}>Categoría</label>
              <input
                id={ids.category}
                type="text"
                value={category}
                maxLength={TEMPLATE_CATEGORY_MAX}
                aria-invalid={categoryError ? true : undefined}
                onChange={(event) => setCategory(event.target.value)}
              />
              {categoryError && <span role="alert" className="templates-modal__error">{categoryError}</span>}
            </div>

            <div className="templates-modal__name">
              <label htmlFor={ids.description}>Descripción (opcional)</label>
              <input
                id={ids.description}
                type="text"
                value={description}
                maxLength={TEMPLATE_DESCRIPTION_MAX}
                aria-invalid={descriptionError ? true : undefined}
                onChange={(event) => setDescription(event.target.value)}
              />
              {descriptionError && <span role="alert" className="templates-modal__error">{descriptionError}</span>}
            </div>

            {submitError && (
              <p role="alert" className="templates-modal__error">{submitError}</p>
            )}
          </div>
        )}
      </Modal.Body>

      <Modal.Footer>
        {saved ? (
          <Button variant="primary" label="Cerrar" onClick={onClose} />
        ) : (
          <>
            <Button variant="secondary" label="Cancelar" onClick={onClose} disabled={submitting} />
            <Button
              variant="primary"
              icon="IconDeviceFloppy"
              iconSize={16}
              label="Guardar plantilla"
              isLoading={submitting}
              onClick={() => void handleSave()}
            />
          </>
        )}
      </Modal.Footer>
    </>
  );
}
