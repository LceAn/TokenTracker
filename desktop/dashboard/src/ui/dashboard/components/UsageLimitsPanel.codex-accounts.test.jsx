import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copy, setCopyLocale } from "../../../lib/copy";
import { EN_LOCALE, ZH_CN_LOCALE } from "../../../lib/locale";
import { UsageLimitsPanel } from "./UsageLimitsPanel.jsx";

// The other Codex accounts of the machine inside the Codex row
// (xiufengsun/TokenTracker#1163): what the Limits page makes of
// codex.extra_accounts[].

vi.mock("../../../lib/api", () => ({
  saveProviderApiKey: vi.fn(),
  isLocalhostHost: () => true,
  updateCursorConnection: vi.fn(),
}));

const RESET_AT = 1_800_000_000;

function window(usedPercent, limitWindowSeconds) {
  return { used_percent: usedPercent, limit_window_seconds: limitWindowSeconds, reset_at: RESET_AT };
}

function extraAccount(overrides = {}) {
  return {
    configured: true,
    label: "codex-work",
    plan_type: "plus",
    plan_label: "Plus",
    error: null,
    primary_window: window(12, 18000),
    secondary_window: window(34, 604800),
    credit_window: null,
    spark_primary_window: null,
    spark_secondary_window: null,
    reset_credits: null,
    stale: false,
    cached_at: "2026-12-10T08:00:00.000Z",
    ...overrides,
  };
}

const primaryAccount = {
  configured: true,
  error: null,
  plan_label: "Plus",
  primary_window: window(80, 18000),
  secondary_window: window(90, 604800),
};

function personalAccount(overrides = {}) {
  return extraAccount({
    label: "personal",
    plan_type: "pro",
    plan_label: "Pro",
    primary_window: window(4, 18000),
    secondary_window: window(56, 604800),
    ...overrides,
  });
}

function renderPanel(codex, displayMode) {
  return render(
    <UsageLimitsPanel order={["codex"]} codex={codex} displayMode={displayMode} />,
  );
}

function blockOf(name) {
  return screen.getByRole("button", { name }).closest("[data-codex-extra-account]");
}

function section() {
  return screen.getByText(copy("limits.codex.extra_accounts.title")).closest("[data-codex-extra-accounts]");
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    font: "",
    measureText: (text) => ({ width: String(text).length * 6 }),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  setCopyLocale(EN_LOCALE);
});

describe("UsageLimitsPanel: other Codex accounts", () => {
  it("lists every other account under its own title, open, with its windows beside the primary ones", () => {
    renderPanel({ ...primaryAccount, extra_accounts: [extraAccount(), personalAccount()] });

    expect(section()).toBeInTheDocument();
    expect(within(section()).getAllByText(copy("limits.codex.extra_accounts.title"))).toHaveLength(1);
    for (const [name, fiveHour, weekly] of [["codex-work · Plus", "12%", "34%"], ["personal · Pro", "4%", "56%"]]) {
      const block = blockOf(name);
      expect(block).toBeInTheDocument();
      expect(within(block).getByRole("button", { name })).toHaveAttribute("aria-expanded", "true");
      expect(within(block).getByText("5h").closest("div")).toHaveTextContent(fiveHour);
      expect(within(block).getByText("7d").closest("div")).toHaveTextContent(weekly);
    }
    // The primary account's rows are where they were.
    expect(screen.getByText("80%")).toBeInTheDocument();
    expect(screen.getByText("90%")).toBeInTheDocument();
  });

  it("folds one account away without touching the primary rows or the other accounts", () => {
    renderPanel({ ...primaryAccount, extra_accounts: [extraAccount(), personalAccount()] });
    const card = screen.getByText("Codex Plus").closest("[role='button']");
    const work = within(blockOf("codex-work · Plus")).getByRole("button", { name: "codex-work · Plus" });

    fireEvent.click(work);

    expect(work).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("12%")).not.toBeInTheDocument();
    expect(screen.queryByText("34%")).not.toBeInTheDocument();
    expect(screen.getByText("4%")).toBeInTheDocument();
    expect(screen.getByText("80%")).toBeInTheDocument();
    // The click stayed inside the account: the card did not expand.
    expect(card).toHaveAttribute("aria-expanded", "false");

    // A key pressed on the account's title does not reach the card either.
    fireEvent.keyDown(work, { key: "Enter" });
    fireEvent.keyDown(work, { key: " " });
    expect(card).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(work);
    expect(work).toHaveAttribute("aria-expanded", "true");
    expect(card).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("12%")).toBeInTheDocument();
  });

  it("says on the account whose sign-in has expired what to do, in the reader's language", () => {
    setCopyLocale(ZH_CN_LOCALE);
    renderPanel({
      ...primaryAccount,
      extra_accounts: [
        extraAccount({
          error: "Codex refused this account's sign-in (HTTP 401). Its tokens are only read here, never refreshed.",
          auth_action_required: "reauth",
        }),
        personalAccount(),
      ],
    });

    // Presence, not toBeVisible: the panel fades in from opacity 0.
    expect(within(blockOf("codex-work · Plus")).getByText(copy("limits.codex.extra_accounts.sign_in_expired"))).toBeInTheDocument();
    expect(screen.queryByText(/HTTP 401/)).not.toBeInTheDocument();
    expect(within(blockOf("personal · Pro")).getByText("4%")).toBeInTheDocument();
    expect(screen.queryByText(copy("limits.reauth.badge"))).not.toBeInTheDocument();
  });

  it("shows a failed read as it comes, on that account alone", () => {
    renderPanel({
      ...primaryAccount,
      extra_accounts: [extraAccount({ error: "Codex usage request timed out." }), personalAccount()],
    });

    expect(within(blockOf("codex-work · Plus")).getByText("Codex usage request timed out.")).toBeInTheDocument();
    expect(within(blockOf("codex-work · Plus")).queryByText("5h")).not.toBeInTheDocument();
    expect(within(blockOf("personal · Pro")).getByText("56%")).toBeInTheDocument();
    // Once: on that account. The primary account carries no error of its own.
    expect(screen.getAllByText(/timed out/)).toHaveLength(1);
    expect(screen.getByText("80%")).toBeInTheDocument();
  });

  it("shows no data for an account that was read but has no windows", () => {
    renderPanel({
      ...primaryAccount,
      extra_accounts: [extraAccount({ primary_window: null, secondary_window: null })],
    });

    expect(within(blockOf("codex-work · Plus")).getByText(copy("limits.status.no_data"))).toBeInTheDocument();
  });

  it("keeps the other accounts when the primary account is not signed in", () => {
    renderPanel({ configured: false, extra_accounts: [extraAccount()] });

    expect(screen.getByText(copy("limits.status.not_connected"))).toBeInTheDocument();
    expect(within(blockOf("codex-work · Plus")).getByText("12%")).toBeInTheDocument();
  });

  it("keeps the other accounts when the primary account failed", () => {
    renderPanel({ configured: true, error: "Codex usage request timed out.", extra_accounts: [extraAccount()] });

    expect(screen.getByText("Codex usage request timed out.")).toBeInTheDocument();
    expect(within(blockOf("codex-work · Plus")).getByText("12%")).toBeInTheDocument();
  });

  it("follows the remaining display mode like the primary rows", () => {
    renderPanel({ ...primaryAccount, extra_accounts: [extraAccount()] }, "remaining");

    expect(within(blockOf("codex-work · Plus")).getByText("5h").closest("div")).toHaveTextContent("88%");
    expect(screen.getByText("20%")).toBeInTheDocument();
  });

  it("gives an account the credit and reset rows the primary card has", () => {
    renderPanel({
      ...primaryAccount,
      extra_accounts: [extraAccount({
        credit_window: { used_percent: 10, limit_credits: 100, used_credits: 10, remaining_credits: 90, reset_at: RESET_AT },
        reset_credits: {
          available_count: 1,
          total_earned_count: 1,
          credits: [{ status: "available", reset_type: "weekly", granted_at: "2030-01-01T10:45:00.000Z", expires_at: "2030-01-11T10:45:00.000Z" }],
        },
      })],
    });

    const block = blockOf("codex-work · Plus");
    expect(within(block).getByText(copy("limits.label.codex_credits"))).toBeInTheDocument();
    expect(within(block).getByText(copy("limits.codex_reset_bank.title"))).toBeInTheDocument();
    expect(block.querySelectorAll("[data-reset-bank-row]")).toHaveLength(1);
    expect(document.querySelectorAll("[data-reset-bank-row]")).toHaveLength(1);
  });

  it("titles an account by its name alone when its plan is unknown", () => {
    renderPanel({ ...primaryAccount, extra_accounts: [extraAccount({ plan_type: null, plan_label: null })] });

    expect(within(section()).getByRole("button", { name: "codex-work" })).toBeInTheDocument();
  });

  it("shows nothing of it when there is no other account", () => {
    const { unmount } = renderPanel(primaryAccount);
    expect(screen.queryByText(copy("limits.codex.extra_accounts.title"))).not.toBeInTheDocument();
    unmount();

    for (const extraAccounts of [[], null, "codex-work", [{ configured: false }]]) {
      const view = renderPanel({ ...primaryAccount, extra_accounts: extraAccounts });
      expect(screen.queryByText(copy("limits.codex.extra_accounts.title"))).not.toBeInTheDocument();
      expect(screen.queryByText("80%")).toBeInTheDocument();
      view.unmount();
    }
  });
});
