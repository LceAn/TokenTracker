import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copy } from "../../../lib/copy";
import { LIMITS_LAYOUT_STORAGE_KEY } from "../../../hooks/use-limits-layout-prefs.js";
import { LimitsBoard } from "../LimitsBoard.jsx";

// This fork: the Limits page's board. What a card holds is the panel's own
// drawing; both pieces it takes from there are stood in for here.
vi.mock("../../../ui/dashboard/components/UsageLimitsPanel.jsx", () => ({
  LimitProfileWindows: ({ provider }) => <div data-testid={`windows-${provider}`} />,
  renderProviderGroup: (id) => <div data-testid={`group-${id}`} />,
}));

vi.mock("../limits-board.css", () => ({}));

const connected = (used = 40) => ({
  configured: true,
  error: null,
  primary_window: { used_percent: used, reset_at: "2026-05-04T06:02:56Z" },
});
const notConnected = { configured: false };
const cardIds = (container) => [...container.querySelectorAll("[data-limit-card]")].map((card) => card.dataset.limitCard);

function renderBoard(props = {}) {
  return render(
    <LimitsBoard
      order={["codex", "gemini", "kimi"]}
      codex={connected()}
      gemini={notConnected}
      kimi={connected(20)}
      displayMode="used"
      onMove={vi.fn()}
      {...props}
    />,
  );
}

describe("LimitsBoard (this fork)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("leaves out the providers that are not connected, and says how many there are", () => {
    const { container } = renderBoard();

    expect(cardIds(container)).toEqual(["codex", "kimi"]);
    expect(screen.getByText(copy("limits.board.connected_count", { count: 2 }))).toBeTruthy();
    expect(screen.getByRole("button", { name: copy("limits.board.show_unconnected", { count: 1 }) })).toBeTruthy();
  });

  it("shows them when asked, each saying it is not connected, and takes them back", () => {
    const { container } = renderBoard();

    fireEvent.click(screen.getByRole("button", { name: copy("limits.board.show_unconnected", { count: 1 }) }));
    expect(cardIds(container)).toEqual(["codex", "gemini", "kimi"]);
    const gemini = container.querySelector('[data-limit-card="gemini"]');
    expect(gemini).toHaveAttribute("data-connection", "unconnected");
    expect(within(gemini).getByText(copy("limits.board.not_connected_body"))).toBeTruthy();
    expect(within(gemini).getByText(copy("limits.status.not_connected"))).toBeTruthy();
    expect(within(gemini).queryByTestId("windows-gemini")).toBeNull();
    expect(within(gemini).getByText(copy("limits.board.how_to_connect"))).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: copy("limits.board.hide_unconnected") }));
    expect(cardIds(container)).toEqual(["codex", "kimi"]);
  });

  it("keeps nothing out when the setting that hides them is off", () => {
    window.localStorage.setItem(LIMITS_LAYOUT_STORAGE_KEY, JSON.stringify({ hideUnconnected: false }));
    const { container } = renderBoard();

    expect(cardIds(container)).toEqual(["codex", "gemini", "kimi"]);
    expect(screen.queryByRole("button", { name: copy("limits.board.show_unconnected", { count: 1 }) })).toBeNull();
    expect(screen.getByText(copy("limits.board.connected_count", { count: 2 }))).toBeTruthy();
  });

  it("says so when nothing is connected, and offers the way to connect", () => {
    const { container } = renderBoard({ codex: notConnected, kimi: notConnected });

    expect(cardIds(container)).toEqual([]);
    expect(screen.getByText(copy("limits.board.empty_title"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: copy("limits.board.show_unconnected", { count: 3 }) })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: copy("limits.board.how_to_connect") }));
    expect(cardIds(container)).toEqual(["codex", "gemini", "kimi"]);
  });

  it("says all are hidden when the user hid every provider", () => {
    renderBoard({ visibility: { codex: false, gemini: false, kimi: false } });
    expect(screen.getByText(copy("limits.status.all_hidden"))).toBeTruthy();
  });

  it("says the limits could not be read, and asks again, rather than that nothing is connected", () => {
    const onRetry = vi.fn();
    const { container } = renderBoard({
      codex: undefined,
      kimi: undefined,
      loadError: "Local auth request failed with HTTP 401",
      onRetry,
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Local auth request failed with HTTP 401");
    expect(screen.getByText(copy("limits.board.failed_title"))).toBeTruthy();
    expect(screen.queryByText(copy("limits.board.empty_title"))).toBeNull();
    expect(screen.queryByText(copy("limits.board.connected_count", { count: 0 }))).toBeNull();
    expect(screen.queryByRole("button", { name: copy("limits.board.layout") })).toBeNull();
    expect(cardIds(container)).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: copy("limits.board.retry") }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("opens a provider's details, as the panel draws them, when its card is chosen", () => {
    const onProviderKeySaved = vi.fn();
    const { container } = renderBoard({ onProviderKeySaved });

    fireEvent.click(container.querySelector('[data-limit-card="codex"]'));
    expect(screen.getByTestId("group-codex")).toBeTruthy();
    expect(screen.queryByTestId("group-kimi")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: copy("limits.board.close") }));
    expect(screen.queryByTestId("group-codex")).toBeNull();
  });

  it("marks a card whose window is nearly used up", () => {
    const { container } = renderBoard({ codex: connected(95), kimi: connected(78) });

    expect(container.querySelector('[data-limit-card="codex"]')).toHaveAttribute("data-urgency", "high");
    expect(container.querySelector('[data-limit-card="kimi"]')).toHaveAttribute("data-urgency", "mid");
  });

  it("does not mark a card whose numbers could not be read", () => {
    const { container } = renderBoard({
      codex: { configured: true, error: "network down", primary_window: { used_percent: 95 } },
    });

    const codex = container.querySelector('[data-limit-card="codex"]');
    expect(codex).toHaveAttribute("data-connection", "error");
    expect(codex).not.toHaveAttribute("data-urgency");
    expect(within(codex).getByText("network down")).toBeTruthy();
  });

  it("lists the most used first when that is the order chosen", () => {
    window.localStorage.setItem(LIMITS_LAYOUT_STORAGE_KEY, JSON.stringify({ sort: "urgent" }));
    const { container } = renderBoard({ kimi: connected(91) });

    expect(cardIds(container)).toEqual(["kimi", "codex"]);
  });

  it("gives every card a handle to drag it by while arranging, and takes them back when done", () => {
    const { container } = renderBoard();

    expect(container.querySelector('[aria-label="Drag to move Codex"]')).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: copy("limits.board.arrange") }));
    expect(screen.getByText(copy("limits.board.arrange_hint"))).toBeTruthy();
    for (const name of ["Codex", "Kimi"]) {
      expect(screen.getByLabelText(copy("limits.board.drag_handle", { name }))).toBeTruthy();
    }

    fireEvent.click(screen.getByRole("button", { name: copy("limits.board.arrange_done") }));
    expect(container.querySelector('[aria-label="Drag to move Codex"]')).toBeNull();
  });

  it("offers no arranging when there is one card, or nowhere to save the order", () => {
    const one = renderBoard({ kimi: notConnected });
    expect(screen.queryByRole("button", { name: copy("limits.board.arrange") })).toBeNull();
    one.unmount();

    const two = renderBoard({ kimi: connected(), onMove: undefined });
    expect(two.queryByRole("button", { name: copy("limits.board.arrange") })).toBeNull();
  });
});
