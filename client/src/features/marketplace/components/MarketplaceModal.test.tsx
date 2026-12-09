import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

vi.mock("./MarketplaceCatalog", () => ({
  MarketplaceCatalog: () => <div data-testid="catalog" />,
}));

const { MarketplaceModal } = await import("./MarketplaceModal");

function Probe() {
  return <output data-testid="pathname">{useLocation().pathname}</output>;
}

describe("MarketplaceModal", () => {
  it("abre la página con el icono de la cabecera, sin enlace de texto en el cuerpo", () => {
    render(
      <MemoryRouter initialEntries={["/home"]}>
        <Routes>
          <Route path="*" element={<MarketplaceModal onClose={vi.fn()} />} />
        </Routes>
        <Probe />
      </MemoryRouter>,
    );

    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByTestId("catalog")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Abrir en página completa" }));
    expect(screen.getByTestId("pathname").textContent).toBe("/marketplace/plugins");
  });
});
