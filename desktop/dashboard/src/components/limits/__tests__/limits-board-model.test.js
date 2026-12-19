import { describe, expect, it } from "vitest";
import {
  buildBoardRows,
  isProviderUnconnected,
  providerConnection,
  providerUrgency,
  sortBoardProviders,
  subscriptionByProvider,
  urgencyLevel,
} from "../limits-board-model.js";

// Three days before 2026-05-04T06:02:56Z, in case a test reads the clock.
const NOW = Date.parse("2026-05-01T06:02:56Z");

const row = (extra = {}) => ({
  configured: true,
  error: null,
  primary_window: { used_percent: 40, reset_at: "2026-05-04T06:02:56Z" },
  ...extra,
});

describe("limits board: connected or not", () => {
  it("is not connected when nothing was configured", () => {
    expect(isProviderUnconnected("codex", undefined)).toBe(true);
    expect(isProviderUnconnected("codex", { configured: false })).toBe(true);
    expect(isProviderUnconnected("codex", row())).toBe(false);
  });

  it("follows the panel for the rows it lists as unlinked", () => {
    expect(isProviderUnconnected("claude", row({ limits_status: "not_applicable" }))).toBe(true);
    expect(isProviderUnconnected("claude", row({ limits_status: "ok" }))).toBe(false);
    for (const status of ["not_installed", "disabled", "unavailable"]) {
      expect(isProviderUnconnected("antigravity", row({ limits_status: status }))).toBe(true);
    }
    expect(isProviderUnconnected("antigravity", row({ limits_status: "ok" }))).toBe(false);
    expect(isProviderUnconnected("opencodeGo", row({ subscription_status: "inactive" }))).toBe(true);
    expect(isProviderUnconnected("opencodeGo", row({ subscription_status: "active" }))).toBe(false);
  });

  it("tells a failed read, a login needed and a saved copy apart from current numbers", () => {
    expect(providerConnection("codex", { configured: false })).toBe("unconnected");
    expect(providerConnection("codex", row({ error: "network" }))).toBe("error");
    expect(providerConnection("codex", row({ auth_action_required: "reauth" }))).toBe("reauth");
    expect(providerConnection("codex", row({ cached: true }))).toBe("cached");
    expect(providerConnection("codex", row({ provenance: { stale: true } }))).toBe("cached");
    expect(providerConnection("codex", row())).toBe("live");
  });
});

describe("limits board: how full", () => {
  it("takes the fullest of a provider's windows", () => {
    expect(providerUrgency("codex", row())).toBe(40);
    expect(providerUrgency("codex", row({
      primary_window: { used_percent: 40 },
      secondary_window: { used_percent: 91 },
    }))).toBe(91);
    expect(providerUrgency("claude", { five_hour: { utilization: 55 } })).toBe(55);
    expect(providerUrgency("claude", { five_hour: { utilization: 150 } })).toBe(100);
  });

  it("has nothing to measure without a window, a row, or a spec", () => {
    expect(providerUrgency("codex", { configured: false })).toBeNull();
    expect(providerUrgency("codex", undefined)).toBeNull();
    expect(providerUrgency("no-such-provider", row())).toBeNull();
  });

  it("marks a card from three quarters, and more from nine tenths", () => {
    expect(urgencyLevel(null)).toBeNull();
    expect(urgencyLevel(74)).toBeNull();
    expect(urgencyLevel(75)).toBe("mid");
    expect(urgencyLevel(90)).toBe("high");
  });
});

describe("limits board: order", () => {
  const dataById = {
    codex: row({ primary_window: { used_percent: 80 } }),
    kimi: row({ primary_window: { used_percent: 20 } }),
    // Claude's windows are read from other fields than the primary one.
    claude: { five_hour: { utilization: 40 } },
  };
  const nameOf = (id) => ({ kimi: "Kimi", codex: "Codex", claude: "Claude", gemini: "Gemini" })[id] || id;

  it("leaves the order alone", () => {
    expect(sortBoardProviders(["kimi", "codex"], { sort: "order", dataById })).toEqual(["kimi", "codex"]);
    expect(sortBoardProviders(["kimi", "codex"], { dataById })).toEqual(["kimi", "codex"]);
  });

  it("puts the most used first, and what has nothing to measure last", () => {
    expect(sortBoardProviders(["kimi", "gemini", "codex", "claude"], { sort: "urgent", dataById }))
      .toEqual(["codex", "claude", "kimi", "gemini"]);
  });

  it("goes by the name", () => {
    expect(sortBoardProviders(["kimi", "codex", "claude"], { sort: "name", dataById, nameOf }))
      .toEqual(["claude", "codex", "kimi"]);
  });
});

describe("limits board: rows", () => {
  const connected = { codex: row(), kimi: row({ primary_window: { used_percent: 95 } }) };
  const notConnected = { configured: false };

  it("leaves out the ones not connected, and counts them", () => {
    const board = buildBoardRows({
      order: ["codex", "gemini", "kimi"],
      dataById: { ...connected, gemini: notConnected },
      now: NOW,
    });
    expect(board.rows.map((item) => item.id)).toEqual(["codex", "kimi"]);
    expect(board.connectedCount).toBe(2);
    expect(board.unconnectedCount).toBe(1);
  });

  it("lists them when asked, or when the setting is off", () => {
    const args = { order: ["codex", "gemini"], dataById: { codex: row(), gemini: notConnected }, now: NOW };
    expect(buildBoardRows({ ...args, showUnconnected: true }).rows.map((item) => item.id)).toEqual(["codex", "gemini"]);
    expect(buildBoardRows({ ...args, hideUnconnected: false }).rows.map((item) => item.id)).toEqual(["codex", "gemini"]);
    expect(buildBoardRows({ ...args }).rows.map((item) => item.id)).toEqual(["codex"]);
  });

  it("keeps a hidden provider's row only when a subscription was entered for it", () => {
    const subscriptions = [{ provider: "gemini", service: "gemini", nextBillingAt: "2026-06-01T00:00:00Z" }];
    const base = {
      order: ["codex", "gemini"],
      dataById: { codex: row(), gemini: notConnected },
      visibility: { codex: true, gemini: false },
      now: NOW,
    };
    expect(buildBoardRows(base).rows.map((item) => item.id)).toEqual(["codex"]);
    const withSubscription = buildBoardRows({ ...base, subscriptions });
    expect(withSubscription.rows.map((item) => item.id)).toEqual(["codex", "gemini"]);
    expect(withSubscription.rows[1].subscription).toBe(subscriptions[0]);
    // The subscription keeps the row on the page although the provider is not
    // connected, so it is not one of the ones left out.
    expect(withSubscription.connectedCount).toBe(2);
    expect(withSubscription.unconnectedCount).toBe(0);
    // Until subscription display is switched off.
    expect(buildBoardRows({ ...base, subscriptions, showSubscriptions: false }).rows.map((item) => item.id))
      .toEqual(["codex"]);
  });

  it("gives the custom credit service no row until it is set up", () => {
    const board = buildBoardRows({ order: ["customCredits"], dataById: { customCredits: notConnected }, hideUnconnected: false, now: NOW });
    expect(board.rows).toEqual([]);
    expect(board.unconnectedCount).toBe(0);
  });

  it("sorts what it lists", () => {
    const board = buildBoardRows({
      order: ["kimi", "gemini", "codex"],
      dataById: { ...connected, gemini: notConnected },
      sort: "urgent",
      showUnconnected: true,
      now: NOW,
    });
    expect(board.rows.map((item) => item.id)).toEqual(["kimi", "codex", "gemini"]);
  });

  it("skips a provider there is no spec for", () => {
    const board = buildBoardRows({ order: ["codex", "mystery"], dataById: connected, now: NOW });
    expect(board.rows.map((item) => item.id)).toEqual(["codex"]);
  });
});

describe("limits board: subscriptions", () => {
  const day = (iso) => new Date(iso).getTime();
  const subs = [
    { provider: "codex", service: "a", nextBillingAt: "2026-05-10T00:00:00Z" },
    { provider: "codex", service: "b", nextBillingAt: "2026-05-02T00:00:00Z" },
    { provider: "kimi", service: "old", nextBillingAt: "2026-04-01T00:00:00Z" },
    { provider: "kimi", service: "older", nextBillingAt: "2026-03-01T00:00:00Z" },
    { provider: "claude", service: "no date", nextBillingAt: "not a date" },
    { service: "no provider" },
  ];

  it("keeps the one that ends soonest among those still running, and the one that ended last when all have", () => {
    const byProvider = subscriptionByProvider(subs, day("2026-05-01T12:00:00Z"));
    expect(byProvider.get("codex").service).toBe("b");
    expect(byProvider.get("kimi").service).toBe("old");
    expect(byProvider.has("claude")).toBe(false);
    expect(byProvider.size).toBe(2);
  });

  it("takes nothing from a list that is not one", () => {
    expect(subscriptionByProvider(null).size).toBe(0);
  });
});
