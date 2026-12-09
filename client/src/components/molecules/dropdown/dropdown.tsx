import React, { useState, useRef, useEffect } from "react";
import type { DropdownProps } from "./dropdown.types";
import { type DropdownItemProps, DropdownItem, DropdownDivider } from "./components";
import { useViewportPlacement } from "./useViewportPlacement";

import "./dropdown.css";

/** Type guard para detectar Dropdown.Item */
function isDropdownItem(
  element: React.ReactElement,
): element is React.ReactElement<DropdownItemProps> {
  return element.type === DropdownItem;
}

export function Dropdown({
  trigger,
  position = "bottom-start",
  disabled = false,
  children,
  className = "",
  ...props
}: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  // El menú sigue montado mientras isClosing es true: es lo que permite que
  // la animación de salida llegue a reproducirse antes de desaparecer del
  // DOM (antes, `setIsOpen(false)` lo desmontaba en el mismo tick).
  const [isClosing, setIsClosing] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // `position` es la preferencia; la efectiva se voltea si el menú se saldría
  // del viewport (y se limita su alto si no cabe en ningún lado).
  const { placement, maxHeight } = useViewportPlacement(
    isOpen,
    position,
    menuRef,
    triggerRef,
  );

  function handleToggle(e: Event | React.SyntheticEvent) {
    if (disabled) return;
    if (isOpen) {
      handleClose(e);
    } else {
      setIsOpen(true);
      setIsClosing(false);
    }
    e.stopPropagation();
  }

  function handleClose(e: Event | React.SyntheticEvent) {
    e.stopPropagation();
    setIsClosing(true);
  }

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(e: MouseEvent) {
      // Si el click fue dentro de un modal portal, no cerrar
      const isInsidePortal = document.querySelector('[data-modal-portal]')
        ?.contains(e.target as Node);

      if (isInsidePortal) return;

      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        handleClose(e);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        handleClose(e);
        triggerRef.current?.focus();
      }

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const items = dropdownRef.current?.querySelectorAll(
          ".dropdown__item:not(:disabled)",
        );
        if (!items?.length) return;

        const currentIndex = Array.from(items).indexOf(
          document.activeElement as HTMLElement,
        );
        let nextIndex =
          e.key === "ArrowDown" ? currentIndex + 1 : currentIndex - 1;

        if (nextIndex < 0) nextIndex = items.length - 1;
        if (nextIndex >= items.length) nextIndex = 0;

        (items[nextIndex] as HTMLElement).focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const containerClasses = [
    "dropdown",
    disabled && "dropdown--disabled",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div ref={dropdownRef} className={containerClasses} {...props}>
      <div
        ref={triggerRef}
        className="dropdown__trigger"
        onClick={(e) => handleToggle(e)}
        role="button"
        aria-haspopup="true"
        aria-expanded={isOpen && !isClosing}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            handleToggle(e);
          }
        }}
      >
        {trigger}
      </div>

      {isOpen && (
        <>
          <div
            className={`dropdown__backdrop${isClosing ? " dropdown__backdrop--closing" : ""}`}
            onClick={handleClose}
          />
          <div
            ref={menuRef}
            className={`dropdown__menu dropdown__menu--${placement}${isClosing ? " dropdown__menu--closing" : ""}`}
            role="menu"
            aria-orientation="vertical"
            style={maxHeight === undefined ? undefined : { maxHeight }}
            onAnimationEnd={(e) => {
              if (isClosing && e.animationName === "dropdown-menu-out") {
                setIsOpen(false);
                setIsClosing(false);
              }
            }}
          >
            {React.Children.map(children, (child) => {
              if (React.isValidElement(child)) {
                if (isDropdownItem(child)) {
                    return React.cloneElement(child, {
                      onClick: (e: React.MouseEvent<HTMLDivElement, MouseEvent>) => {
                        child.props.portalModal === false && child.props.onClick?.(e);
                        e.stopPropagation();
                        handleClose(e);
                      }
                    });
                  }
                return child;
              }
              return child;
            })}
          </div>
        </>
      )}
    </div>
  );
}

Dropdown.displayName = "Dropdown";

Dropdown.Item = DropdownItem;
Dropdown.Divider = DropdownDivider;