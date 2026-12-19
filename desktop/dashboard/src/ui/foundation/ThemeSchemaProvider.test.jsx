import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BUILT_IN_THEMES } from "../../content/themes/built-ins.js";
import { parseThemeText, serializeTheme } from "../../lib/theme/schema";
import { ThemeSchemaProvider, THEME_STORAGE_KEY, useThemeSchema } from "./ThemeSchemaProvider.jsx";

// This fork: the provider that puts a theme on the page. What it hands out is
// read by a small probe, and what it writes is read from the document.
const seaSalt = () => parseThemeText(JSON.stringify(BUILT_IN_THEMES[0])).theme;
const amber = () => parseThemeText(JSON.stringify(BUILT_IN_THEMES[1])).theme;
// The accent as the page's style writes it (three numbers), and what the probe
// says while a theme is worn: both read from the theme, none written out here.
const triplet = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(" ");
const wornAs = (theme, mode) => `${theme.id}:${mode}:${theme.colors[mode].accent}`;

// What applyThemeText handed back, for a test to read.
const applied = { last: undefined };

function Probe() {
  const { theme, mode, accent, setTheme, resetTheme, applyThemeText } = useThemeSchema();
  return (
    <div>
      <output data-testid="probe">{theme ? `${theme.id}:${mode}:${accent}` : "none"}</output>
      <button type="button" onClick={() => setTheme(seaSalt())}>{"wear"}</button>
      <button type="button" onClick={() => setTheme({ id: "not-a-theme" })}>{"wear-wrong"}</button>
      <button type="button" onClick={() => resetTheme()}>{"take-off"}</button>
      <button type="button" onClick={() => { applied.last = applyThemeText("{ not json"); }}>{"apply-wrong"}</button>
    </div>
  );
}

function mount() {
  return render(<ThemeSchemaProvider><Probe /></ThemeSchemaProvider>);
}
const probe = () => screen.getByTestId("probe").textContent;
const style = () => document.getElementById("tt-theme");
const stored = () => window.localStorage.getItem(THEME_STORAGE_KEY);

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  delete document.documentElement.dataset.theme;
});

describe("ThemeSchemaProvider (this fork)", () => {
  it("puts nothing on the page without a theme", () => {
    mount();

    expect(style()).toBeNull();
    expect(probe()).toBe("none");
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(stored()).toBeNull();
  });

  it("wears the theme it finds kept, from the first render", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, serializeTheme(seaSalt()));

    mount();

    expect(style().textContent.startsWith("html:root {\n")).toBe(true);
    expect(style().textContent).toContain(`  --tt-rgb-oai-brand-600: ${triplet(seaSalt().colors.light.accent)};\n`);
    expect(style().getAttribute("data-tt-theme")).toBe("sea-salt");
    expect(document.documentElement.dataset.theme).toBe("sea-salt");
    expect(probe()).toBe(wornAs(seaSalt(), "light"));
  });

  it("wears a theme handed to it, and keeps it", () => {
    mount();

    act(() => screen.getByText("wear").click());

    expect(style().textContent).toContain("html:root.dark {");
    expect(JSON.parse(stored()).id).toBe("sea-salt");
    expect(probe()).toBe(wornAs(seaSalt(), "light"));
  });

  it("refuses what is not a theme, and says what is the matter", () => {
    applied.last = undefined;
    mount();

    act(() => screen.getByText("wear-wrong").click());
    expect(style()).toBeNull();
    expect(stored()).toBeNull();

    // A paste that is not JSON, as one would come.
    act(() => screen.getByText("apply-wrong").click());
    expect(applied.last.theme).toBeNull();
    expect(applied.last.problems).toEqual([{ path: "", reason: "object" }]);
    expect(stored()).toBeNull();
  });

  it("takes the theme off, and the page is as it was", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, serializeTheme(seaSalt()));
    mount();
    expect(style()).not.toBeNull();

    act(() => screen.getByText("take-off").click());

    expect(style()).toBeNull();
    expect(stored()).toBeNull();
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("follows what another window chooses", () => {
    mount();
    expect(style()).toBeNull();

    // As a browser has it: the storage holds the new value when the event comes.
    window.localStorage.setItem(THEME_STORAGE_KEY, serializeTheme(amber()));
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: THEME_STORAGE_KEY, newValue: serializeTheme(amber()) }));
    });
    expect(probe()).toBe(wornAs(amber(), "light"));
    expect(style().getAttribute("data-tt-theme")).toBe("amber");

    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "something-else", newValue: "x" }));
    });
    expect(probe()).toBe(wornAs(amber(), "light"));

    window.localStorage.removeItem(THEME_STORAGE_KEY);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: THEME_STORAGE_KEY, newValue: null }));
    });
    expect(probe()).toBe("none");
  });

  it("reads the mode off the root, and gives the accent of that mode", async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, serializeTheme(seaSalt()));
    mount();
    expect(probe()).toBe(wornAs(seaSalt(), "light"));

    await act(async () => {
      document.documentElement.classList.add("dark");
    });
    expect(probe()).toBe(wornAs(seaSalt(), "dark"));

    await act(async () => {
      document.documentElement.classList.remove("dark");
    });
    expect(probe()).toBe(wornAs(seaSalt(), "light"));
  });

  it("leaves what it cannot read as a theme where it is, and wears nothing", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, '{"schema":"tt-theme/v9","id":"later"}');

    mount();

    expect(style()).toBeNull();
    expect(probe()).toBe("none");
    // A later version may know it.
    expect(stored()).toBe('{"schema":"tt-theme/v9","id":"later"}');
  });
});
