import { useContext } from "react";
import type { ModalHeaderProps } from "./header.types";
import Icon from "#shared/ui/atoms/icons";
import { Button } from "#components/atoms/button";
import { ModalCloseContext } from "../../modal.context";

import "./header.css";

export function ModalHeader({
  className = "",
  onClose,
  title,
  icon,
  onOpenAsPage,
  ...props
}: ModalHeaderProps) {
  // Si estamos dentro de un <Modal>, usamos su cierre animado
  // (fadeOut/scaleOut) en vez de desmontar en seco con el `onClose` directo.
  const requestClose = useContext(ModalCloseContext);
  const handleClose = () => (requestClose ? requestClose() : onClose(false));

  return (
    <div className={`modal__header ${className}`} {...props}>
      <div className="modal__header--content">
        {icon && <Icon name={icon} />}
        <span className="modal__header--content-title">{title}</span>
      </div>

      <div className="modal__header--actions">
        {onOpenAsPage && (
          // Al navegar, la página actual se desmonta junto con el <Modal>: su
          // cleanup libera el scroll lock y restaura el foco.
          <Button
            className="modal__open-page-button"
            variant="ghost"
            icon="IconExternalLink"
            iconSize={18}
            type="button"
            aria-label="Abrir en página completa"
            title="Abrir en página completa"
            onClick={onOpenAsPage}
          />
        )}
        <Button
          className="modal__close-button"
          onClick={handleClose}
          aria-label="Cerrar modal"
          type="button"
          icon="IconX"
        />
      </div>
    </div>
  );
}