import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { commandForServer, InstallCard } from "./InstallCard.jsx";

// The card while there is nothing to show yet. Where the dashboard runs and
// which server it talks to decide what it says, so both are set per test.
const LABELS = {
  "dashboard.install.prompt": "Install Node.js 18+ then run:",
  "dashboard.install.cmd.init": "npx --yes tokentracker-cli init",
  "dashboard.install.copied": "Copied to clipboard",
  "dashboard.install.card.copy": "Copy",
  "dashboard.install.card.copied": "Copied",
  "dashboard.install.card.account_title": "This account has no usage yet",
  "dashboard.install.card.account_body": "Either way works:",
  "dashboard.install.card.desktop_title": "Desktop app",
  "dashboard.install.card.desktop_body": "Download this fork's app and sign in to the same account.",
  "dashboard.install.card.desktop_action": "Download the app",
  "dashboard.install.card.cli_title": "Command line",
  "dashboard.install.card.cli_body": "Install Node.js 18+ and run:",
  "dashboard.install.card.cli_aria": "Copy the three lines",
  "dashboard.install.card.machine_title": "No usage found on this computer yet",
  "dashboard.install.card.machine_body": "Usage appears here after you work with a tool.",
};

const where = vi.hoisted(() => ({ local: false, official: false, url: "https://example.invalid", anonKey: "anon_example" }));
const clipboard = vi.hoisted(() => ({ text: null, write: null }));

vi.mock("../../../lib/copy", () => ({
  copy: (key) => LABELS[key] || key,
}));

vi.mock("../../../lib/host-mode", () => ({
  isLocalDashboardHost: () => where.local,
}));

vi.mock("../../../lib/insforge-config", () => ({
  getInsforgeRemoteUrl: () => where.url,
  getInsforgeAnonKey: () => where.anonKey,
  isOfficialInsforgeInstance: () => where.official,
}));

vi.mock("../../../lib/safe-browser", () => ({
  safeWriteClipboard: async (text) => {
    clipboard.text = text;
    return clipboard.write === null ? true : clipboard.write;
  },
}));

const INIT = "npx --yes tokentracker-cli init";

describe("the card while there is nothing to show yet", () => {
  beforeEach(() => {
    where.local = false;
    where.official = false;
    where.url = "https://example.invalid";
    where.anonKey = "anon_example";
    clipboard.text = null;
    clipboard.write = null;
  });

  it("is upstream's card on the official cloud: the prompt and the one command", async () => {
    const user = userEvent.setup();
    where.official = true;
    const onCopy = vi.fn();
    render(<InstallCard prompt={LABELS["dashboard.install.prompt"]} command={INIT} copied={false} onCopy={onCopy} />);

    expect(screen.getByText(LABELS["dashboard.install.prompt"])).toBeInTheDocument();
    expect(screen.getByText(INIT)).toBeInTheDocument();
    expect(screen.queryByText(LABELS["dashboard.install.card.account_title"])).toBeNull();

    await user.click(screen.getByRole("button", { name: /npx --yes tokentracker-cli init/ }));
    expect(onCopy).toHaveBeenCalledTimes(1);
  });

  it("on another server offers the fork's apps and the command line pointed at that server", async () => {
    const user = userEvent.setup();
    render(<InstallCard prompt="unused" command={INIT} copied={false} onCopy={vi.fn()} />);

    expect(screen.getByText(LABELS["dashboard.install.card.account_title"])).toBeInTheDocument();
    expect(screen.getByRole("link", { name: LABELS["dashboard.install.card.desktop_action"] }))
      .toHaveAttribute("href", "https://github.com/LceAn/TokenTracker/releases");

    const command = screen.getByRole("button", { name: LABELS["dashboard.install.card.cli_aria"] });
    expect(command).toHaveTextContent('export TOKENTRACKER_INSFORGE_BASE_URL="https://example.invalid"');
    expect(command).toHaveTextContent('export TOKENTRACKER_INSFORGE_ANON_KEY="anon_example"');
    expect(command).toHaveTextContent(INIT);
    // Not the official package on its own: that would send usage to the
    // official cloud. The two lines that point it here come first.
    expect(command.textContent.startsWith('export TOKENTRACKER_INSFORGE_BASE_URL')).toBe(true);

    await user.click(command);
    expect(clipboard.text).toBe([
      'export TOKENTRACKER_INSFORGE_BASE_URL="https://example.invalid"',
      'export TOKENTRACKER_INSFORGE_ANON_KEY="anon_example"',
      INIT,
    ].join("\n"));
  });

  it("writes the command line the way a Windows shell takes it", async () => {
    const user = userEvent.setup();
    const platform = Object.getOwnPropertyDescriptor(Navigator.prototype, "platform");
    Object.defineProperty(window.navigator, "platform", { value: "Win32", configurable: true });
    try {
      render(<InstallCard prompt="unused" command={INIT} copied={false} onCopy={vi.fn()} />);
      const command = screen.getByRole("button", { name: LABELS["dashboard.install.card.cli_aria"] });
      expect(command).toHaveTextContent('$env:TOKENTRACKER_INSFORGE_BASE_URL = "https://example.invalid"');
      expect(command).not.toHaveTextContent("export ");

      await user.click(command);
      expect(clipboard.text.split("\n")).toHaveLength(3);
      expect(clipboard.text.split("\n")[2]).toBe(INIT);
    } finally {
      if (platform) Object.defineProperty(window.navigator, "platform", platform);
    }
  });

  it("inside the desktop app says why a computer can be empty, with nothing to install", () => {
    where.local = true;
    render(<InstallCard prompt="unused" command={INIT} copied={false} onCopy={vi.fn()} />);

    expect(screen.getByText(LABELS["dashboard.install.card.machine_title"])).toBeInTheDocument();
    expect(screen.getByText(LABELS["dashboard.install.card.machine_body"])).toBeInTheDocument();
    expect(screen.queryByText(INIT)).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("commandForServer", () => {
  it("names the server in both shells and ends with the command it was given", () => {
    const posix = commandForServer("https://example.invalid", "anon_example", false, INIT);
    const powershell = commandForServer("https://example.invalid", "anon_example", true, INIT);

    expect(posix.split("\n")).toEqual([
      'export TOKENTRACKER_INSFORGE_BASE_URL="https://example.invalid"',
      'export TOKENTRACKER_INSFORGE_ANON_KEY="anon_example"',
      INIT,
    ]);
    expect(powershell.split("\n")).toEqual([
      '$env:TOKENTRACKER_INSFORGE_BASE_URL = "https://example.invalid"',
      '$env:TOKENTRACKER_INSFORGE_ANON_KEY = "anon_example"',
      INIT,
    ]);
  });
});
