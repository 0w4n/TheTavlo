import type { PanelTemplate } from "#features/panels/domain/panelTemplate.entity";

interface TemplateCardProps {
  template: PanelTemplate;
  isSelected: boolean;
  onSelect: (id: string) => void;
}

/** Una plantilla seleccionable (botón con `aria-pressed`) dentro de su categoría. */
export default function TemplateCard({ template, isSelected, onSelect }: TemplateCardProps) {
  const widgetCount = template.widgets.length;

  return (
    <button
      type="button"
      className="templates-modal__item"
      aria-pressed={isSelected}
      onClick={() => onSelect(template.id)}
    >
      <span className="templates-modal__item-name">{template.name}</span>
      <span className="templates-modal__item-meta">
        {widgetCount} {widgetCount === 1 ? "widget" : "widgets"}
        {template.description ? ` · ${template.description}` : ""}
      </span>
    </button>
  );
}
