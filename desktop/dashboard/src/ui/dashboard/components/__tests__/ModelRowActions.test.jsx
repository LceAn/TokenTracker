import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAllModels, buildFleetData, modelRowIdentities } from "../../../../lib/model-breakdown";
import { copy } from "../../../../lib/copy";
import { mergeModelRows, useModelEditor } from "../ModelRowActions.jsx";
import { UsageOverview } from "../UsageOverview.jsx";

const breakdown = {
  sources: [
    { source: "cli", totals: { total_tokens: 70 }, models: [
      { model: "alpha", totals: { total_tokens: 40, total_cost_usd: 2 } },
      { model: "vendor/alpha", totals: { total_tokens: 30, total_cost_usd: 1 } },
    ] },
    { source: "other", totals: { total_tokens: 50 }, models: [
      { model: "beta", totals: { total_tokens: 50, total_cost_usd: 5 } },
    ] },
  ],
};

const fleet = buildFleetData(breakdown);
const all = buildAllModels(fleet);
const store = { scope: "test-models", groups: [], replace: vi.fn() };

afterEach(() => {
  localStorage.removeItem("tt.modelNames.v1:test-models");
  vi.clearAllMocks();
});

describe("model row actions", () => {
  it("keeps unrelated groups and out-of-range names on both sides of a merge", () => {
    const other = { name: "other", members: ["older"] };
    const groups = mergeModelRows([
      { name: "Alpha", members: ["alpha-old"] }, other, { name: "BETA", members: ["beta-old"] },
    ], { ...all[0], spellings: ["Alpha", "vendor/alpha"] }, { ...all[1], spellings: ["beta"] });
    expect(groups[0]).toBe(other);
    expect(groups[1].name).toBe("BETA");
    expect(groups[1].members).toEqual(["Alpha", "alpha-old", "beta-old", "vendor/alpha"]);
  });

  it("preserves usage, cost and all raw spellings across tools", () => {
    const { result } = renderHook(() => useModelEditor(store, fleet, all));
    const [a, b] = all.map(model => result.current.entry(model));
    const groups = mergeModelRows([], a, b);
    expect(groups).toEqual([{ name: "beta", members: ["alpha", "vendor/alpha"] }]);
    const merged = buildAllModels(buildFleetData(breakdown, { groups }));
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ usage: 120, share: 100, merged: true });
    expect(merged[0].cost).toBe(all[0].cost + all[1].cost);
    expect(merged[0].members).toHaveLength(3);
  });

  it("shows the members of a group with one spelling per tool", () => {
    const groups = [{ name: "beta", members: ["alpha"] }];
    const single = buildFleetData(breakdown, { groups }).map(p => ({
      ...p, models: p.models.filter(m => m.name !== "vendor/alpha"),
    }));
    const [row] = buildAllModels(single);
    expect(row.merged).toBe(true);
    expect(row.members.map(m => m.name).sort()).toEqual(["alpha", "beta"]);
    expect(modelRowIdentities(single).byName.get("alpha")).toBe("beta");
  });

  it("shares an alias with the vendor spelling, isolates accounts and restores the original", () => {
    const { result, rerender } = renderHook(scope => useModelEditor({ ...store, scope }, fleet, all), { initialProps: store.scope });
    const model = result.current.entry(all[0]);
    expect(result.current.rename(model, " BETA ")).toBe(copy("usage.models.duplicate"));
    expect(result.current.rename(model, " ")).toBe(copy("settings.model_groups.error.name"));
    act(() => { result.current.rename(model, "My Model"); });
    expect(result.current.entry(fleet[0].models[1]).label).toBe("My Model");
    expect(all[0].name).toBe("alpha");
    rerender("other-user");
    expect(result.current.entry(all[0]).label).toBe("alpha");
    rerender(store.scope);
    expect(result.current.entry(all[0]).label).toBe("My Model");
    act(() => { result.current.rename(model, model.name); });
    expect(result.current.entry(all[0]).label).toBe("alpha");
  });

  it("requires confirmation and leaves the rows intact when the write fails", async () => {
    store.replace.mockResolvedValueOnce(false);
    const { container } = render(<UsageOverview periods={[]} fleetData={fleet} modelActions={store} />);
    fireEvent.click(container.querySelector('[aria-controls="provider-details-all"]'));
    fireEvent.click(screen.getByRole("button", { name: copy("usage.models.merge", { name: "alpha" }) }));
    expect(store.replace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: copy("dashboard.device_card.merge_confirm") }));
    await waitFor(() => expect(screen.getByRole("alert")).toBeVisible());
    expect(store.replace).toHaveBeenCalledWith([{ name: "beta", members: ["alpha", "vendor/alpha"] }]);
    expect(container.querySelectorAll("[data-model-rank-row]")).toHaveLength(2);
  });
});
