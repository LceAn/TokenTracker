import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ThemeGallery } from "./ThemeGallery.jsx";
import { ThemeSchemaProvider, THEME_STORAGE_KEY, MODULE_STORAGE_KEY, useThemeSchema } from "../../ui/foundation/ThemeSchemaProvider.jsx";
import { copy } from "../../lib/copy";
import { BOT_COLOR_CHOICES } from "../../lib/bot-appearance.js";
import { BOT_COLORS, DEFAULT_LAYOUT, DEFAULT_PET, DEFAULT_WIDGET, PACK_SCHEMA } from "../../lib/theme/pack";
import amber from "../../content/themes/amber.json";
import graphite from "../../content/themes/graphite.json";

const request = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ signedIn: true, getAccessToken: async () => "account" }));
vi.mock("../../lib/api", () => ({ themeGallery: request }));
vi.mock("../../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: () => auth }));
vi.mock("../../hooks/use-cloud-badges.js", () => ({ useCloudBadges: () => ({ settled: true, achievements: [] }) }));
const pack = { schema: PACK_SCHEMA, name: "Sprig", pet: { ...DEFAULT_PET, character: "sprout" } };
const button = id => screen.getAllByRole("button", { name: copy(`studio.${id}`) })[0];
const click = id => fireEvent.click(button(id));
let palette;
function Probe() { palette = useThemeSchema(); return null; }
function mount(gallery = false) {
  return render(<ThemeSchemaProvider><Probe />{gallery && <ThemeGallery />}</ThemeSchemaProvider>);
}

beforeEach(() => {
  localStorage.clear();
  request.mockReset().mockResolvedValue({ items: [{ id: 7, pack, mine: true }], more: false });
});
afterEach(() => { delete window.chrome; });

it("can inspect, publish with confirmation and withdraw an owned pack", async () => {
  mount(true);
  expect(await screen.findByText("Sprig")).toBeVisible();
  fireEvent.click(screen.getByText("Sprig").closest("article").querySelector("button"));
  expect(screen.getByLabelText(copy("studio.pet"))).toBeChecked();
  expect(screen.getByLabelText(copy("studio.dashboard"))).not.toBeChecked();
  expect(localStorage.getItem(MODULE_STORAGE_KEY)).toBeNull();
  click("publish");
  expect(request).toHaveBeenCalledTimes(1);
  click("confirm");
  await screen.findByText(copy("studio.published"));
  expect(request).toHaveBeenCalledWith("account", { action: "publish", pack: { ...pack, author: "" } }, undefined);
  click("remove");
  click("removeConfirm");
  await waitFor(() => expect(screen.queryByText("Sprig")).toBeNull());
  expect(request).toHaveBeenLastCalledWith("account", { action: "remove", id: 7 }, undefined);
});

it("applies only selected parts and never replays native commands at startup", () => {
  expect(BOT_COLORS).toEqual(BOT_COLOR_CHOICES);
  const postMessage = vi.fn();
  window.chrome = { webview: { postMessage } };
  const view = mount();
  act(() => palette.applyThemeText(JSON.stringify(graphite)));
  const before = localStorage.getItem(THEME_STORAGE_KEY);
  act(() => palette.applyPack({ ...pack, widget: { ...DEFAULT_WIDGET, bar: "square" } }));
  expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(before);
  const messages = postMessage.mock.calls.map(([raw]) => JSON.parse(raw));
  expect(messages.map(m => m.key)).toEqual(["widgetTheme", "character", "size", "botColor"]);
  expect(JSON.parse(messages[0].value).bar).toBe("square");
  expect(messages[1].value).toBe("sprout");
  postMessage.mockClear();
  act(() => expect(palette.applyPack({ ...pack, dashboard: { ...DEFAULT_LAYOUT, theme: amber } })).toBe(false));
  expect(postMessage).not.toHaveBeenCalled();
  view.unmount();
  mount();
  expect(palette.modules.pet.character).toBe("sprout");
  expect(postMessage).not.toHaveBeenCalled();
});

it("persists typography and card style even without a custom palette, and resets them", () => {
  const view = mount();
  act(() => palette.applyPack({ ...pack, dashboard: { font: "serif", cards: "raised", scale: 115, theme: null, look: {} } }));
  view.unmount();
  mount();
  expect(document.documentElement.dataset).toMatchObject({ ttFont: "serif", ttScale: "115", ttCards: "raised" });
  act(() => palette.resetTheme());
  expect(document.documentElement.dataset.ttScale).toBeUndefined();
  expect(palette.modules.pet.character).toBe("sprout");
});
