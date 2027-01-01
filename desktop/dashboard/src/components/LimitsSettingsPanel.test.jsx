import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LimitsSettingsPanel } from "./LimitsSettingsPanel.jsx";

vi.mock("../lib/copy", () => ({
  copy: (key, params) => params ? key + JSON.stringify(params) : key,
}));

function open() {
  const prefs = {
    order: ["codex", "claude", "opencodeGo"],
    visibility: { codex: true, claude: false, opencodeGo: true },
    toggle: vi.fn(), setAllVisible: vi.fn(), moveToward: vi.fn(), moveUp: vi.fn(), moveDown: vi.fn(),
  };
  const view = (props) => <LimitsSettingsPanel prefs={props} />;
  const { rerender } = render(view(prefs));
  return {
    user: userEvent.setup({ delay: null }), prefs,
    search: screen.getByRole("searchbox"),
    status: screen.getByRole("combobox"),
    update: (visibility) => rerender(view({ ...prefs, visibility })),
  };
}

describe("Settings provider list", () => {
  it("filters normalized model provider IDs without affecting order or unrelated providers", async () => {
    const { user, search, prefs } = open();
    expect(screen.getAllByRole("switch")).toHaveLength(3);
    expect(screen.getByText(/enabled_count/)).toHaveTextContent('{"enabled":2,"total":3}');
    await user.type(search, "ＯＰＥＮ　code");
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    expect(screen.queryByText("limits.settings.disable_all")).toBeNull();
    expect(screen.queryByRole("button", { name: /sidebar.drag/ })).toBeNull();
    await user.click(screen.getByRole("switch"));
    expect(prefs.toggle).toHaveBeenCalledWith("opencodeGo");
    expect(prefs.setAllVisible).not.toHaveBeenCalled();
    expect(prefs.moveToward).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "settings.prices.clear" }));
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    expect(screen.getAllByRole("switch")).toHaveLength(3);
    await user.click(screen.getByText("limits.settings.disable_all"));
    expect(prefs.setAllVisible).toHaveBeenCalledWith(false);
  });

  it("combines text and visibility and recovers from no matches", async () => {
    const { user, search, status } = open();
    await user.selectOptions(status, "hidden");
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "false");
    await user.type(search, "codex");
    expect(screen.getByText("settings.limits.filter.empty")).toBeVisible();
    expect(screen.queryByRole("switch")).toBeNull();
    await user.keyboard("{Escape}");
    expect(status).toHaveValue("hidden");
    expect(screen.getByRole("switch")).toHaveAccessibleName(/claude/);
    await user.click(screen.getByRole("button", { name: "settings.prices.clear" }));
    expect(status).toHaveValue("all");
  });

  it("keeps focus in the list when changing a filtered provider removes the row", async () => {
    const { user, status, update } = open();
    await user.selectOptions(status, "visible");
    await user.click(screen.getAllByRole("switch")[0]);
    update({ codex: false, claude: false, opencodeGo: true });
    expect(screen.getByRole("switch")).toHaveFocus();
    await user.click(screen.getByRole("switch"));
    update({ codex: false, claude: false, opencodeGo: false });
    expect(status).toHaveFocus();
  });

  it("offers step controls with correct boundaries and reserves touch dragging for the handle", async () => {
    const { user, prefs } = open();
    const up = screen.getAllByRole("button", { name: /sidebar.moveUp/ });
    const down = screen.getAllByRole("button", { name: /sidebar.moveDown/ });
    expect(up[0]).toBeDisabled();
    expect(down.at(-1)).toBeDisabled();
    await user.click(down[0]);
    await user.click(up[1]);
    expect(prefs.moveDown).toHaveBeenCalledWith("codex");
    expect(prefs.moveUp).toHaveBeenCalledWith("claude");
    const grip = screen.getAllByRole("button", { name: /sidebar.drag/ })[0];
    expect(grip).toHaveClass("touch-none");
    expect(grip.parentElement).not.toHaveClass("touch-none");
    expect(prefs.toggle).not.toHaveBeenCalled();
  });
});
