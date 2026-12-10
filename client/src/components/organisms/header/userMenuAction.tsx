import type { DropdownItemProps } from "#components/molecules/dropdown";
import { UserAvatar } from "#components/atoms/userAvatar/UserAvatar";
import { MarketplaceModal } from "#features/marketplace";
import type { HeaderAction } from "./header.types";

interface UserMenuOptions {
  userId: string;
  onSignOut: () => void;
  /** Opciones extra que van ANTES de Marketplace/Ajustes (p. ej. compartir el panel). */
  extraOptions?: DropdownItemProps[];
  /** Muestra "Marketplace" (modal con los plugins instalados primero). @default true */
  includeMarketplace?: boolean;
}

/**
 * Acción de header "avatar del usuario + dropdown". Es la misma para Home y
 * para los paneles, así ambos headers son idénticos; lo que cambia entre
 * pantallas son solo las `extraOptions`.
 */
export function buildUserMenuAction({
  userId,
  onSignOut,
  extraOptions = [],
  includeMarketplace = true,
}: UserMenuOptions): HeaderAction {
  const marketplaceOption: DropdownItemProps = {
    icon: "IconPuzzle",
    label: "Marketplace",
    portalModal: true,
    render: (onClose) => <MarketplaceModal onClose={onClose} />,
  };

  return {
    type: "dropdown",
    childrenTrigger: <UserAvatar name={userId} />,
    className: "header__user-dropdown",
    options: [
      ...extraOptions,
      ...(includeMarketplace ? [marketplaceOption] : []),
      {
        icon: "IconSettings",
        label: "Ajustes",
        onClick: () => {
          window.location.href = "/app/settings";
        },
      },
      {
        icon: "IconLogout",
        label: "Cerrar Sesión",
        danger: true,
        onClick: onSignOut,
      },
    ],
  };
}