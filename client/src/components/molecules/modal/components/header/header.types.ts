import type { HTMLAttributes } from "react";

export interface ModalHeaderProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * Content of the header
   */
  onClose: (open: boolean) => void;
  title: string;
  icon?: string;
  /**
   * Cuando se pasa, muestra un botón de solo icono ("Abrir en página
   * completa") junto al de cerrar. Quien lo pasa navega a la ruta de página.
   */
  onOpenAsPage?: () => void;
}