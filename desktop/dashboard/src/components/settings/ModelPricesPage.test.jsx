import React from "react";
import { MemoryRouter } from "react-router-dom";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModelPricesPage } from "./ModelPricesPage.jsx";
import { showToast } from "../../ui/components/Toast.jsx";
import { isLocalDashboardHost } from "../../lib/host-mode";

vi.mock("../../ui/components/Toast.jsx", () => ({ showToast: vi.fn() }));
vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
  getCopyLocale: () => "en",
}));
vi.mock("../../lib/host-mode", () => ({ isLocalDashboardHost: vi.fn(() => true) }));
vi.mock("../../lib/local-api-auth", () => ({
  getLocalApiAuthHeaders: async () => ({ "x-tokentracker-local-auth": "local-token" }),
  clearLocalApiAuthToken: () => {},
}));

const TABLE = {
  generatedAt: "2026-05-26T11:12:29.761Z",
  count: 3,
  models: [
    { id: "claude-sonnet-4-5", provider: "anthropic", input: 3, output: 15, cacheRead: 0.3, context: 200000 },
    { id: "gpt-4o", provider: "openai", input: 2.5, output: 10, cacheRead: 1.25, context: 128000 },
    { id: "deepseek-chat", provider: "deepseek", input: 0.27, output: 1.1, cacheRead: null, context: null },
  ],
};

function answer() {
  return Promise.resolve({ ok: true, json: async () => TABLE });
}

// The route the editor talks to, and what a local server holds for it.
const RULES_PATH = "/functions/tokentracker-pricing-config";
const ALIAS = { source: "dsh", model: "gpt-6.2-sol-example-gateway", alias: "gpt-6.2-sol" };
const RATES = { source: "*", model: "qwen3.8-max-preview", input: 2, output: 6, cache_read: 0.17, cache_write: 2.5 };
const TIMES = { source: "claude", model: "claude-sonnet-4-5", multiplier: 0.1 };
const KEY = "settings.prices.rules";

const json = (body, status = 200) => ({ ok: status < 300 && status >= 200, status, json: async () => body });

// A local server that answers the price table and the rules route. A POST
// replaces the saved list unless `refuse` is given.
function serve({ rules = [ALIAS, RATES, TIMES], sources = ["claude", "dsh", "opencode"], extra = {}, refuse = null } = {}) {
  const calls = [];
  let saved = rules;
  vi.stubGlobal("fetch", vi.fn(async (url, init = {}) => {
    const method = init.method || "GET";
    calls.push({ url, method, headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : null });
    if (!url.includes("model-prices.json") && url !== RULES_PATH) return json({}, 404);
    if (url !== RULES_PATH) return answer();
    if (method === "GET") return json({ ok: true, rules: saved, sources, ...extra });
    if (refuse) return json({ ok: false, ...refuse }, 400);
    saved = JSON.parse(init.body).rules;
    return json({ ok: true, rules: saved, sources, ...extra });
  }));
  return calls;
}

async function openPage() {
  render(
    <MemoryRouter initialEntries={["/settings?section=prices&view=rules"]}><ModelPricesPage /></MemoryRouter>,
  );
  await act(async () => {});
  await act(async () => {});
}

const posts = (calls) => calls.filter((call) => call.url === RULES_PATH && call.method === "POST");
const submitButton = () => screen.getByRole("button", { name: `${KEY}.form.submit` });
// Typing without the pause between keys. The whole suite runs many files at
// once, and the form below is typed into a dozen times.
const fastUser = () => userEvent.setup({ delay: null });

describe("ModelPricesPage", () => {
  beforeEach(() => {
    vi.mocked(isLocalDashboardHost).mockReturnValue(true);
    vi.stubGlobal("fetch", vi.fn(answer));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("can look up a price without dropping a custom rule draft", async () => {
    const calls = serve({ rules: [] });
    await openPage();
    const user = fastUser();
    expect(calls.some((call) => call.url.includes("model-prices.json"))).toBe(false);
    await user.type(screen.getByLabelText(KEY + ".form.model"), "local-draft");
    await user.click(screen.getByRole("tab", { name: "settings.prices.view.table" }));
    expect(await screen.findByRole("table")).toBeVisible();
    await user.click(screen.getByRole("tab", { name: KEY + ".title" }));
    expect(screen.getByLabelText(KEY + ".form.model")).toHaveValue("local-draft");
    expect(posts(calls)).toHaveLength(0);
  });

  it("loads the bundled table and lists a row per model", async () => {
    render(<ModelPricesPage />, { wrapper: MemoryRouter });
    await act(async () => {});

    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(TABLE.models.length + 1);
    expect(screen.getByText("claude-sonnet-4-5")).toBeInTheDocument();
    // Prices are shown per million tokens, with a dash where there is none.
    expect(screen.getByText("3.00")).toBeInTheDocument();
    expect(screen.getByText("15.00")).toBeInTheDocument();
  });

  it("copies the exact ID and explains how to recover from a clipboard error", async () => {
    const user = fastUser();
    render(<ModelPricesPage />, { wrapper: MemoryRouter });
    const button = await screen.findByRole("button", { name: /prices\.copy_id.*gpt-4o/ });
    await user.click(button);
    expect(await navigator.clipboard.readText()).toBe("gpt-4o");
    expect(showToast).toHaveBeenLastCalledWith(expect.objectContaining({ title: "settings.prices.copied" }));
    const write = vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error());
    await user.click(button);
    expect(showToast).toHaveBeenLastCalledWith(expect.objectContaining({ title: "settings.prices.copy_failed" }));
    expect(screen.getByText("gpt-4o")).toBeVisible();
    write.mockRestore();
  });

  it("recovers when the section closed before the first price response", async () => {
    vi.mocked(isLocalDashboardHost).mockReturnValue(false);
    let attempts = 0;
    let finish;
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (!url.includes("model-prices.json")) return json({}, 404);
      if (++attempts === 1) return new Promise((resolve) => { finish = resolve; });
      return answer();
    }));
    const page = (active) => <ModelPricesPage active={active} />;
    const { rerender } = render(page(true), { wrapper: MemoryRouter });
    rerender(page(false));
    rerender(page(true));
    await act(async () => { finish(json({ models: [] })); });
    expect(await screen.findByText("gpt-4o")).toBeInTheDocument();
    rerender(page(false));
    rerender(page(true));
    expect(attempts).toBe(2);
  });

  it("reaches the last model past the old cap and resets the page for prefix and text filters", async () => {
    const models = Array.from({ length: 83 }, (_, index) => ({
      id: "remote/model-" + (index + 1), input: index / 1000, output: 1, cacheRead: null,
    }));
    models.push({ id: "local", input: 0, output: 0, cacheRead: 0 });
    vi.stubGlobal("fetch", vi.fn(async () => json({ models })));
    const user = fastUser();
    render(<ModelPricesPage />, { wrapper: MemoryRouter });
    const pager = await screen.findByLabelText("settings.prices.page");
    expect(screen.getAllByRole("row")).toHaveLength(26);
    await user.selectOptions(pager, "3");
    expect(screen.getByText("remote/model-83")).toBeVisible();
    expect(screen.getByRole("button", { name: "settings.prices.next" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "settings.prices.previous" }));
    expect(pager).toHaveValue("2");
    await user.selectOptions(screen.getByLabelText("settings.prices.prefix"), "");
    expect(screen.getByText("local")).toBeVisible();
    expect(screen.getAllByRole("row")).toHaveLength(2);
    await user.type(screen.getByRole("searchbox"), "remote");
    await user.click(screen.getByRole("button", { name: "settings.prices.clear" }));
    expect(screen.getByRole("searchbox")).toHaveFocus();
    expect(screen.getByLabelText("settings.prices.page")).toHaveValue("0");
  });

  it("sorts rates in either direction, preserving tiny amounts, zero and missing rates", async () => {
    const models = [
      { id: "a", input: null }, { id: "b", input: 0.00013 }, { id: "c", input: 0 },
    ];
    vi.stubGlobal("fetch", vi.fn(async () => json({ models })));
    const user = fastUser();
    render(<ModelPricesPage />, { wrapper: MemoryRouter });
    await screen.findByRole("table");
    await user.selectOptions(screen.getByLabelText("settings.prices.sort"), "input");
    const names = () => screen.getAllByRole("row").slice(1).map((row) => row.cells[0].textContent);
    expect(names()).toEqual(["c", "b", "a"]);
    expect(screen.getByText("0.00013")).toBeVisible();
    expect(screen.getByText("0.00")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "settings.prices.desc" }));
    expect(names()).toEqual(["b", "c", "a"]);
    expect(screen.getByRole("columnheader", { name: "settings.prices.column.input" })).toHaveAttribute("aria-sort", "descending");
  });

  it("recovers from malformed data in place without losing the query", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json({ models: [null] })).mockImplementation(answer));
    const user = fastUser();
    render(<ModelPricesPage />, { wrapper: MemoryRouter });
    await screen.findByRole("alert");
    await user.type(screen.getByRole("searchbox"), "gpt");
    await user.click(screen.getByRole("button", { name: "cloud.action.retry" }));
    expect(await screen.findByText("gpt-4o")).toBeVisible();
    expect(screen.getByRole("searchbox")).toHaveValue("gpt");
    expect(screen.getAllByRole("row")).toHaveLength(2);
  });

  it("filters by model or provider", async () => {
    render(<ModelPricesPage />, { wrapper: MemoryRouter });
    await act(async () => {});

    await act(async () => {
      await userEvent.setup().type(screen.getByRole("searchbox"), "openai");
    });

    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(2);
    expect(screen.getByText("gpt-4o")).toBeInTheDocument();
    expect(screen.queryByText("claude-sonnet-4-5")).toBeNull();
  });

  it("says so when nothing matches", async () => {
    render(<ModelPricesPage />, { wrapper: MemoryRouter });
    await act(async () => {});

    await act(async () => {
      await userEvent.setup().type(screen.getByRole("searchbox"), "zzz");
    });

    expect(screen.getByText("settings.prices.empty")).toBeInTheDocument();
  });

  it("reports a table that cannot be read", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({ ok: false, status: 404 })));
    render(<ModelPricesPage />, { wrapper: MemoryRouter });
    await act(async () => {});

    expect(screen.getByRole("alert")).toHaveTextContent("settings.prices.error");
    // A server that does not know the rules route leaves the page as it was.
    expect(screen.queryByRole("button", { name: `${KEY}.form.submit` })).toBeNull();
  });

  it("lists the saved rules with their purpose and keeps the table a tab away", async () => {
    const calls = serve({
      rules: [
        ALIAS,
        RATES,
        TIMES,
        { source: "dsh", model: "gpt-6.2-astra-pro", alias: "gpt-6.2-astra", note: "gpt-6.2-astra" },
      ],
    });
    await openPage();

    expect(calls.filter((call) => call.url === RULES_PATH)).toHaveLength(1);
    // The sentence the page owes its reader.
    expect(screen.getByText(`${KEY}.subtitle`)).toBeInTheDocument();
    // An id the tables do not know, priced as another one, under its tool.
    expect(screen.getByText("gpt-6.2-sol-example-gateway")).toBeInTheDocument();
    expect(screen.getByText(`${KEY}.price_as:{"model":"gpt-6.2-sol"}`)).toBeInTheDocument();
    // Under the same tool as the rule that changes nothing.
    expect(screen.getAllByText("provider.display.deepseek_harness")).toHaveLength(2);
    // Four rates of the user's own, for every tool.
    expect(screen.getByText(
      "settings.prices.column.input 2 · settings.prices.column.output 6 · settings.prices.column.cache 0.17 · settings.prices.rules.column.cache_write 2.5",
    )).toBeInTheDocument();
    expect(screen.getAllByText(`${KEY}.any_tool`).length).toBeGreaterThanOrEqual(2);
    // A multiplier, and a rule that changes nothing.
    expect(screen.getByText(`${KEY}.times:{"factor":"0.1"}`)).toBeInTheDocument();
    expect(screen.getByText(`${KEY}.no_effect:{"model":"gpt-6.2-astra"}`)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: `${KEY}.remove:{"model":"gpt-6.2-sol-example-gateway"}` })).toHaveLength(1);
    await fastUser().click(screen.getByRole("tab", { name: "settings.prices.view.table" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("has the editor, and nothing saved, on a fresh install", async () => {
    serve({ rules: [] });
    await openPage();

    expect(screen.getByText(`${KEY}.empty`)).toBeInTheDocument();
    expect(submitButton()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: new RegExp(`${KEY}.remove:`) })).toBeNull();
  });

  it("adds a rule for a tool and a model, priced as another model", async () => {
    const calls = serve({ rules: [] });
    await openPage();
    const user = fastUser();

    await act(async () => {
      await user.click(screen.getByRole("combobox", { name: `${KEY}.form.tool` }));
    });
    const listbox = await screen.findByRole("listbox");
    // The tools this device has usage for, under their names.
    expect(within(listbox).getAllByRole("option").map((option) => option.textContent)).toEqual([
      `${KEY}.any_tool`, "Claude", "provider.display.deepseek_harness", "Opencode",
    ]);
    await act(async () => {
      await user.click(within(listbox).getByRole("option", { name: "provider.display.deepseek_harness" }));
    });
    await act(async () => {
      await user.type(screen.getByLabelText(`${KEY}.form.model`), "gpt-6.2-sol-example-gateway");
      await user.type(screen.getByLabelText(`${KEY}.form.alias`), "gpt-6.2-sol");
    });
    expect(posts(calls)).toHaveLength(0);
    await act(async () => {
      await user.click(submitButton());
    });

    // The whole list goes, with local-auth, and what comes back is what is listed.
    expect(posts(calls)).toHaveLength(1);
    expect(posts(calls)[0].headers["x-tokentracker-local-auth"]).toBe("local-token");
    expect(posts(calls)[0].body).toEqual({ rules: [ALIAS] });
    expect(await screen.findByText(`${KEY}.price_as:{"model":"gpt-6.2-sol"}`)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("limits.customCredits.saved");
    // The form is empty again; the tool stays for the rule that may follow.
    expect(screen.getByLabelText(`${KEY}.form.model`)).toHaveValue("");
    expect(screen.getByRole("combobox", { name: `${KEY}.form.tool` })).toHaveTextContent("provider.display.deepseek_harness");
  });

  it("adds a rule with the user's own rates, a field left empty being 0", async () => {
    const calls = serve({ rules: [] });
    await openPage();
    const user = fastUser();

    await act(async () => {
      await user.click(screen.getByRole("button", { name: `${KEY}.form.kind_rates` }));
    });
    await act(async () => {
      await user.type(screen.getByLabelText(`${KEY}.form.model`), "qwen3.8-max-preview");
      await user.type(screen.getByLabelText("settings.prices.column.input"), "2");
      await user.type(screen.getByLabelText("settings.prices.column.output"), "6");
      await user.type(screen.getByLabelText("settings.prices.column.cache"), "0.17");
    });
    expect(screen.getByText(`${KEY}.form.rates_hint`)).toBeInTheDocument();
    await act(async () => {
      await user.click(submitButton());
    });

    expect(posts(calls)[0].body).toEqual({
      rules: [{ source: "*", model: "qwen3.8-max-preview", input: 2, output: 6, cache_read: 0.17, cache_write: 0 }],
    });
    // Listed with its four rates, and no longer "nothing saved".
    expect(await screen.findByText(
      "settings.prices.column.input 2 · settings.prices.column.output 6 · settings.prices.column.cache 0.17 · settings.prices.rules.column.cache_write 0",
    )).toBeInTheDocument();
    expect(screen.queryByText(`${KEY}.empty`)).toBeNull();
  });

  it("adds a multiplier", async () => {
    const calls = serve({ rules: [] });
    await openPage();
    const user = fastUser();

    await act(async () => {
      await user.click(screen.getByRole("button", { name: `${KEY}.form.kind_multiplier` }));
      await user.type(screen.getByLabelText(`${KEY}.form.model`), "claude-sonnet-4-5");
      await user.type(screen.getByLabelText(`${KEY}.form.multiplier`), "0.5");
      await user.click(submitButton());
    });

    expect(posts(calls)[0].body).toEqual({ rules: [{ source: "*", model: "claude-sonnet-4-5", multiplier: 0.5 }] });
    expect(await screen.findByText(`${KEY}.times:{"factor":"0.5"}`)).toBeInTheDocument();
  });

  it("removes a rule, sending the list without it", async () => {
    const calls = serve();
    await openPage();
    const user = fastUser();

    await act(async () => {
      await user.click(screen.getByRole("button", { name: `${KEY}.remove:{"model":"qwen3.8-max-preview"}` }));
    });

    expect(posts(calls)).toHaveLength(1);
    expect(posts(calls)[0].body).toEqual({ rules: [ALIAS, TIMES] });
    // Gone from the list; the other rules stay.
    await waitFor(() => expect(screen.queryByText("qwen3.8-max-preview")).toBeNull());
    expect(screen.queryByRole("button", { name: `${KEY}.remove:{"model":"qwen3.8-max-preview"}` })).toBeNull();
    expect(screen.getByText("gpt-6.2-sol-example-gateway")).toBeInTheDocument();
  });

  it("says what is wrong with an alias rule in words, and sends nothing", async () => {
    const calls = serve({ rules: [RATES] });
    await openPage();
    const user = fastUser();
    const model = () => screen.getByLabelText(`${KEY}.form.model`);
    const alert = () => screen.getByRole("alert");

    // No model id.
    await act(async () => {
      await user.click(submitButton());
    });
    expect(alert()).toHaveTextContent(`${KEY}.error.model`);
    expect(screen.getByLabelText(KEY + ".form.model")).toHaveFocus();
    expect(document.activeElement).toHaveAccessibleDescription(alert().textContent);

    // An alias, with nothing to price it as.
    await act(async () => {
      await user.type(model(), "gpt-6.2-sol-example-gateway");
      await user.click(submitButton());
    });
    expect(alert()).toHaveTextContent(`${KEY}.error.alias`);
    expect(screen.getByLabelText(KEY + ".form.alias")).toHaveFocus();
    expect(document.activeElement).toHaveAccessibleDescription(alert().textContent);

    // Priced as itself, which is what no rule does.
    await act(async () => {
      await user.type(screen.getByLabelText(`${KEY}.form.alias`), "GPT-6.2-Sol-Example-Gateway");
      await user.click(submitButton());
    });
    expect(alert()).toHaveTextContent(`${KEY}.error.alias_same`);
    expect(screen.getByLabelText(KEY + ".form.alias")).toHaveFocus();
    expect(document.activeElement).toHaveAccessibleDescription(alert().textContent);

    // Already a rule for this model in this tool.
    await act(async () => {
      await user.clear(model());
      await user.type(model(), "Qwen3.8-Max-Preview");
      await user.type(screen.getByLabelText(`${KEY}.form.alias`), "x");
      await user.click(submitButton());
    });
    expect(alert()).toHaveTextContent(`${KEY}.error.duplicate`);
    expect(screen.getByLabelText(KEY + ".form.model")).toHaveFocus();
    expect(document.activeElement).toHaveAccessibleDescription(alert().textContent);

    expect(posts(calls)).toHaveLength(0);
  });

  it("says what is wrong with a price and with a multiplier, and sends nothing", async () => {
    const calls = serve({ rules: [] });
    await openPage();
    const user = fastUser();
    const alert = () => screen.getByRole("alert");

    await act(async () => {
      await user.type(screen.getByLabelText(`${KEY}.form.model`), "another-model");
    });

    // A rate below zero.
    await act(async () => {
      await user.click(screen.getByRole("button", { name: `${KEY}.form.kind_rates` }));
    });
    await act(async () => {
      await user.type(screen.getByLabelText("settings.prices.column.input"), "-1");
      await user.click(submitButton());
    });
    expect(alert()).toHaveTextContent(`${KEY}.error.rates`);
    expect(screen.getByLabelText("settings.prices.column.input")).toHaveFocus();
    expect(document.activeElement).toHaveAccessibleDescription(alert().textContent);

    // A multiplier of zero.
    await act(async () => {
      await user.click(screen.getByRole("button", { name: `${KEY}.form.kind_multiplier` }));
    });
    await act(async () => {
      await user.type(screen.getByLabelText(`${KEY}.form.multiplier`), "0");
      await user.click(submitButton());
    });
    expect(alert()).toHaveTextContent(`${KEY}.error.multiplier`);
    expect(screen.getByLabelText(KEY + ".form.multiplier")).toHaveFocus();
    expect(document.activeElement).toHaveAccessibleDescription(alert().textContent);

    expect(posts(calls)).toHaveLength(0);
  });

  it("says why the server refused, in words", async () => {
    const calls = serve({ rules: [], refuse: { error: "no_token_price", source: "lmstudio" } });
    await openPage();
    const user = fastUser();

    await act(async () => {
      await user.type(screen.getByLabelText(`${KEY}.form.model`), "llama-3.1");
      await user.type(screen.getByLabelText(`${KEY}.form.alias`), "llama-3.1-70b");
      await user.click(submitButton());
    });

    expect(posts(calls)).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent(`${KEY}.error.no_token_price:{"tool":"LM Studio"}`);
  });

  it("says when the server refused for a reason it has no sentence for", async () => {
    serve({ rules: [], refuse: { error: "too_many", index: 200 } });
    await openPage();
    const user = fastUser();

    await act(async () => {
      await user.type(screen.getByLabelText(`${KEY}.form.model`), "m");
      await user.type(screen.getByLabelText(`${KEY}.form.alias`), "gpt-6.2-sol");
      await user.click(submitButton());
    });

    expect(screen.getByRole("alert")).toHaveTextContent(`${KEY}.error.save`);
  });

  it("says when the saved file was ignored, and which rule is at fault", async () => {
    serve({ rules: [], extra: { error: "rate", errorIndex: 1 } });
    await openPage();

    expect(screen.getByRole("status")).toHaveTextContent(`${KEY}.file_error_rule:{"n":2}`);

    // A fault in the file as a whole has no rule to name.
    cleanup();
    serve({ rules: [], extra: { error: "invalid_json", errorIndex: null } });
    await openPage();

    expect(screen.getByRole("status")).toHaveTextContent(`${KEY}.file_error`);
  });

  it("has no editor where there is no local server", async () => {
    vi.mocked(isLocalDashboardHost).mockReturnValue(false);
    const calls = [];
    vi.stubGlobal("fetch", vi.fn(async (...args) => {
      calls.push(args);
      return answer();
    }));

    render(<ModelPricesPage />, { wrapper: MemoryRouter });
    await act(async () => {});

    expect(screen.queryByRole("tab", { name: KEY + ".title" })).not.toBeInTheDocument();
    // Only the table is asked for.
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toMatch(/model-prices\.json$/);
    expect(screen.queryByRole("button", { name: `${KEY}.form.submit` })).toBeNull();
    expect(screen.getByRole("table")).toBeInTheDocument();
  });
});
