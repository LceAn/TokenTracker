import React from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModelPricesPage } from "./ModelPricesPage.jsx";

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
  getCopyLocale: () => "en",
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

describe("ModelPricesPage", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(answer));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads the bundled table and lists a row per model", async () => {
    render(<ModelPricesPage />);
    await act(async () => {});

    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(TABLE.models.length + 1);
    expect(screen.getByText("claude-sonnet-4-5")).toBeInTheDocument();
    // Prices are shown per million tokens, with a dash where there is none.
    expect(screen.getByText("3.00")).toBeInTheDocument();
    expect(screen.getByText("15.00")).toBeInTheDocument();
  });

  it("filters by model or provider", async () => {
    render(<ModelPricesPage />);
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
    render(<ModelPricesPage />);
    await act(async () => {});

    await act(async () => {
      await userEvent.setup().type(screen.getByRole("searchbox"), "zzz");
    });

    expect(screen.getByText("settings.prices.empty")).toBeInTheDocument();
  });

  it("reports a table that cannot be read", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({ ok: false, status: 404 })));
    render(<ModelPricesPage />);
    await act(async () => {});

    expect(screen.getByRole("alert")).toHaveTextContent("settings.prices.error");
  });
});
