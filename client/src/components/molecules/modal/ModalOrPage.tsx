import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "#components/atoms/button";
import Icon from "#shared/ui/atoms/icons";
import { Modal } from "./modal";
import "./modalOrPage.css";

export interface ModalOrPageProps {
  mode: "modal" | "page";
  title: string;
  icon?: string;
  /** Modal: cierra el modal. Página: vuelve a la vista de origen (navegación). */
  onClose: () => void;
  /** Solo tiene efecto en modo modal: muestra el botón "Abrir en página completa". */
  onOpenAsPage?: () => void;
  /** Acciones al pie (en modo modal va en `Modal.Footer`). */
  footer?: ReactNode;
  /** Texto del botón de volver en modo página. @default "Volver" */
  backLabel?: string;
  /** Tamaño del modal (se ignora en modo página). @default "lg" */
  size?: "sm" | "md" | "lg" | "xl" | "full";
  /**
   * Elemento raíz del modo página. `main` por defecto; usa `section` cuando un
   * layout padre ya aporta el `<main>` (p. ej. MarketplaceLayout).
   * @default "main"
   */
  pageAs?: "main" | "section";
  children: ReactNode;
}

/**
 * Mismo contenido en dos "marcos": modal (con overlay, focus trap, Escape…)
 * o página normal. El modo página NO monta `Modal`, portal, backdrop, clase
 * `modal-open` ni ninguna clase `modal__*`.
 */
export function ModalOrPage({
  mode,
  title,
  icon,
  onClose,
  onOpenAsPage,
  footer,
  size = "lg",
  pageAs = "main",
  backLabel = "Volver",
  children,
}: ModalOrPageProps) {
  if (mode === "modal") {
    return (
      <Modal size={size} onClose={onClose}>
        <Modal.Header
          title={title}
          icon={icon}
          onClose={onClose}
          onOpenAsPage={onOpenAsPage}
        />
        <Modal.Body>{children}</Modal.Body>
        {footer && <Modal.Footer>{footer}</Modal.Footer>}
      </Modal>
    );
  }

  return (
    <PageFrame
      title={title}
      icon={icon}
      onBack={onClose}
      backLabel={backLabel}
      footer={footer}
      as={pageAs}
    >
      {children}
    </PageFrame>
  );
}

interface PageFrameProps {
  title: string;
  icon?: string;
  onBack: () => void;
  backLabel: string;
  footer?: ReactNode;
  as: "main" | "section";
  children: ReactNode;
}

function PageFrame({
  title,
  icon,
  onBack,
  backLabel,
  footer,
  as: Root,
  children,
}: PageFrameProps) {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Al llegar por navegación (p. ej. desde el botón del modal) el foco del
  // elemento que lo abrió ya no existe: lo llevamos al título de la página.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <Root className="page-view" aria-labelledby={headingId}>
      <header className="page-view__header">
        <Button
          variant="ghost"
          icon="IconArrowLeft"
          iconSize={18}
          label={backLabel}
          type="button"
          onClick={onBack}
        />
        <h1 id={headingId} ref={headingRef} tabIndex={-1} className="page-view__title">
          {icon && (
            <span aria-hidden="true">
              <Icon name={icon} />
            </span>
          )}
          {title}
        </h1>
      </header>
      <div className="page-view__body">{children}</div>
      {footer && <footer className="page-view__footer">{footer}</footer>}
    </Root>
  );
}
