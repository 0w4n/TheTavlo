import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import PanelActionButtons from "./panelActions";

vi.mock("#core/globalContext/hooks/useGlobalContext", () => ({
  default: () => ({
    state: { status: "ready", state: { panel: { panelId: "home-1" } } },
  }),
}));

vi.mock("#features/widgets/presentation/hooks/useWidgets", () => ({
  default: () => ({ addWidget: vi.fn() }),
}));

vi.mock("#features/panels/components/templates/modal/TemplatesModal", () => ({
  default: ({ parentPanelId, parentChainIds }: { parentPanelId: string; parentChainIds: string[] }) => (
    <div data-testid="templates-modal">
      {parentPanelId}|{parentChainIds.join(",")}
    </div>
  ),
}));

vi.mock("#features/widgets/components/templates/modWidget/WidgetsModal", () => ({
  default: () => <div data-testid="widgets-modal" />,
}));

describe("PanelActionButtons", () => {
  it("el botón primario abre el modal de Plantillas (con el panel de Home)", () => {
    render(<PanelActionButtons parentChainIds={[]} />);
    expect(screen.queryByTestId("templates-modal")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /plantillas/i }));

    expect(screen.getByTestId("templates-modal").textContent).toBe("home-1|");
    expect(screen.queryByTestId("widgets-modal")).toBeNull();
  });

  it("el botón secundario abre el modal de Widgets", () => {
    render(<PanelActionButtons parentChainIds={[]} />);

    fireEvent.click(screen.getByRole("button", { name: /widgets/i }));

    expect(screen.getByTestId("widgets-modal")).toBeTruthy();
    expect(screen.queryByTestId("templates-modal")).toBeNull();
  });

  it("al montarse, el foco queda en Plantillas", () => {
    render(<PanelActionButtons parentChainIds={[]} />);
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: /plantillas/i }),
    );
  });

  it("no roba el foco si ya hay un modal abierto al montarse", () => {
    const modal = document.createElement("div");
    modal.setAttribute("data-modal-portal", "");
    document.body.appendChild(modal);

    render(<PanelActionButtons parentChainIds={[]} />);
    expect(document.activeElement).not.toBe(
      screen.getByRole("button", { name: /plantillas/i }),
    );

    modal.remove();
  });

  it("en un panel anidado usa su id y su cadena de ancestros", () => {
    render(<PanelActionButtons parentPanelId="p2" parentChainIds={["p1", "p2"]} />);

    fireEvent.click(screen.getByRole("button", { name: /plantillas/i }));

    expect(screen.getByTestId("templates-modal").textContent).toBe("p2|p1,p2");
  });
});
