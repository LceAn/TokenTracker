import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BUILT_IN_THEMES } from "../../content/themes/built-ins.js";
import { LOOK_STORAGE_KEY } from "../../lib/theme/look";
import { parseThemeText, serializeTheme } from "../../lib/theme/schema";
import { ThemeSchemaProvider, THEME_STORAGE_KEY, useThemeSchema } from "./ThemeSchemaProvider.jsx";

// This fork: the provider that puts a theme on the page. What it hands out is
// read by a small probe, and what it writes is read from the document.
const seaSalt = () => parseThemeText(JSON.stringify(BUILT_IN_THEMES[0])).theme;
const amber = () => parseThemeText(JSON.stringify(BUILT_IN_THEMES[1])).theme;
// One that asks nothing, for what a theme does regardless of the rule.
const graphite = () => parseThemeText(JSON.stringify(BUILT_IN_THEMES[4])).theme;
// The accent as the page's style writes it (three numbers), and what the probe
// says while a theme is worn: both read from the theme, none written out here.
const triplet = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(" ");
const wornAs = (theme, mode) => `${theme.id}:${mode}:${theme.colors[mode].accent}`;

// What applyThemeText handed back, for a test to read.
const applied = { last: undefined };
// This fork: three of the themes that come with the app ask for a badge. What
// the account holds is the badges hook's to say; here it is signed in and
// holds all three, unless a test says otherwise.
const held = vi.hoisted(() => ({ badges: [], settled: true }));
vi.mock("../../hooks/use-cloud-badges.js", () => ({
  useCloudBadges: () => ({ status: held.settled ? "ready" : "loading", achievements: held.badges, signedIn: true, settled: held.settled, withheld: [] }),
}));

function Probe() {
  const { theme, mode, accent, look, worn, setTheme, setLook, resetTheme, applyThemeText } = useThemeSchema();
  return (
    <div>
      <output data-testid="probe">{theme ? `${theme.id}:${mode}:${accent}` : "none"}</output>
      <output data-testid="look-probe">{`${look.glass.surfaces}:${look.glass.transparency}:${look.backdrop.kind}`}</output>
      <output data-testid="worn-probe">{worn ? `${worn.id}:${worn.glass.transparency}` : "none"}</output>
      <button type="button" onClick={() => setTheme(seaSalt())}>{"wear"}</button>
      <button type="button" onClick={() => setTheme({ id: "not-a-theme" })}>{"wear-wrong"}</button>
      <button type="button" onClick={() => resetTheme()}>{"take-off"}</button>
      <button type="button" onClick={() => { applied.last = applyThemeText("{ not json"); }}>{"apply-wrong"}</button>
      <button type="button" onClick={() => setLook({ glass: { transparency: 0.6 } })}>{"more-clear"}</button>
      <button type="button" onClick={() => setLook({ backdrop: { kind: "aurora" } })}>{"aurora"}</button>
      <button type="button" onClick={() => setTheme(seaSalt(), { keepLook: true })}>{"keep-look"}</button>
      <button type="button" onClick={() => setTheme(amber())}>{"wear-amber"}</button>
      <button type="button" onClick={() => { applied.last = applyThemeText(serializeTheme(amber())); }}>{"apply-amber"}</button>
      <button type="button" onClick={() => setTheme(graphite())}>{"wear-graphite"}</button>
    </div>
  );
}

function mount() {
  return render(<ThemeSchemaProvider><Probe /></ThemeSchemaProvider>);
}
const probe = () => screen.getByTestId("probe").textContent;
const lookProbe = () => screen.getByTestId("look-probe").textContent;
const wornProbe = () => screen.getByTestId("worn-probe").textContent;
const style = () => document.getElementById("tt-theme");
const lookStyle = () => document.getElementById("tt-look");
const stored = () => window.localStorage.getItem(THEME_STORAGE_KEY);
const keptLook = () => window.localStorage.getItem(LOOK_STORAGE_KEY);
const root = () => document.documentElement;

const EARNS_ALL = [{ id: "streak", tier: 2 }, { id: "veteran", tier: 1 }, { id: "token_titan", tier: 2 }];

beforeEach(() => {
  window.localStorage.clear();
  held.badges = EARNS_ALL;
  held.settled = true;
});

afterEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.ttSurfaces;
  delete document.documentElement.dataset.ttBackdrop;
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
    window.localStorage.setItem(THEME_STORAGE_KEY, serializeTheme(graphite()));
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: THEME_STORAGE_KEY, newValue: serializeTheme(graphite()) }));
    });
    expect(probe()).toBe(wornAs(graphite(), "light"));
    expect(style().getAttribute("data-tt-theme")).toBe("graphite");

    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "something-else", newValue: "x" }));
    });
    expect(probe()).toBe(wornAs(graphite(), "light"));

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

describe("a theme that asks for a badge (this fork)", () => {
  it("is worn while the account holds the badge, as any other theme is", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, serializeTheme(amber()));
    mount();
    expect(probe()).toBe(wornAs(amber(), "light"));
  });

  it("kept from elsewhere, is not worn while the badge is not held — and stays kept, and comes back once it is", () => {
    held.badges = [];
    window.localStorage.setItem(THEME_STORAGE_KEY, serializeTheme(amber()));
    mount();
    expect(style()).toBeNull();
    expect(probe()).toBe("none");
    expect(JSON.parse(stored()).id).toBe("amber");

    // Earned since: the page hears of it and wears the theme it kept.
    held.badges = EARNS_ALL;
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: THEME_STORAGE_KEY, newValue: serializeTheme(amber()) }));
    });
    expect(probe()).toBe(wornAs(amber(), "light"));
  });

  it("stays on while the badges are being brought, so an earned theme does not flash off at every opening", () => {
    held.settled = false;
    window.localStorage.setItem(THEME_STORAGE_KEY, serializeTheme(amber()));
    mount();
    expect(probe()).toBe(wornAs(amber(), "light"));
  });

  it("is refused when handed over without the badge, and a theme that asks nothing is worn", () => {
    held.badges = [];
    mount();

    act(() => screen.getByText("wear-amber").click());
    expect(style()).toBeNull();
    expect(stored()).toBeNull();

    act(() => screen.getByText("wear-graphite").click());
    expect(probe()).toBe(wornAs(graphite(), "light"));
  });

  it("is refused as a paste without the badge, and what opens it is said", () => {
    held.badges = [];
    applied.last = undefined;
    mount();

    act(() => screen.getByText("apply-amber").click());
    expect(applied.last.theme).toBeNull();
    expect(applied.last.problems).toEqual([{ path: "unlock", reason: "locked", ask: { badge: "streak", tier: 2 } }]);
    expect(stored()).toBeNull();
  });
});

describe("the look the page wears with a theme, or with the default (this fork)", () => {
  it("is the default look without a theme, said on the root and written as variables", () => {
    mount();

    expect(lookProbe()).toBe("true:0.35:dunes");
    expect(root().dataset.ttSurfaces).toBe("on");
    expect(root().dataset.ttBackdrop).toBe("dunes");
    expect(lookStyle().textContent).toContain("  --tt-glass-alpha: 0.35;\n");
    expect(lookStyle().textContent).toContain("  --radius-xl: calc(16px * var(--tt-radius));\n");
    expect(document.querySelector("[data-tt-aurora]")).toBeNull();
    expect(keptLook()).toBeNull();
  });

  it("changes under the default look, is kept, and stays when the page comes back", () => {
    const view = mount();

    act(() => screen.getByText("more-clear").click());

    expect(lookProbe()).toBe("true:0.6:dunes");
    expect(lookStyle().textContent).toContain("  --tt-glass-alpha: 0.6;\n");
    expect(JSON.parse(keptLook()).glass.transparency).toBe(0.6);
    expect(stored()).toBeNull();

    view.unmount();
    mount();

    expect(lookProbe()).toBe("true:0.6:dunes");
  });

  it("finds the look that was kept when it comes back", () => {
    window.localStorage.setItem(LOOK_STORAGE_KEY, JSON.stringify({ glass: { transparency: 0.2 }, backdrop: { kind: "aurora" } }));

    mount();

    expect(lookProbe()).toBe("true:0.2:aurora");
    expect(root().dataset.ttBackdrop).toBe("aurora");
    expect(document.querySelector("[data-tt-aurora]")).not.toBeNull();
  });

  it("drops a look that was kept and cannot be read, for the default one", () => {
    window.localStorage.setItem(LOOK_STORAGE_KEY, JSON.stringify({ glass: { blur: "lots" } }));

    mount();

    expect(lookProbe()).toBe("true:0.35:dunes");
  });

  it("takes the look a theme brings, and what was changed before goes with the look before", () => {
    mount();
    act(() => screen.getByText("more-clear").click());
    expect(lookProbe()).toBe("true:0.6:dunes");

    act(() => screen.getByText("wear").click());

    expect(lookProbe()).toBe("true:0.35:none");
    expect(keptLook()).toBeNull();
    expect(wornProbe()).toBe(`${seaSalt().id}:0.35`);
  });

  it("keeps the look when a theme is worn with it asked to", () => {
    mount();
    act(() => screen.getByText("wear").click());
    act(() => screen.getByText("more-clear").click());

    act(() => screen.getByText("keep-look").click());

    expect(probe()).toBe(wornAs(seaSalt(), "light"));
    expect(lookProbe()).toBe("true:0.6:none");
  });

  it("gives the worn theme out with the look it is worn with", () => {
    mount();
    act(() => screen.getByText("wear").click());
    act(() => screen.getByText("more-clear").click());

    expect(wornProbe()).toBe(`${seaSalt().id}:0.6`);
    expect(JSON.parse(keptLook()).glass.transparency).toBe(0.6);
  });

  it("wears an aurora when the look says so, and takes it off with everything else", () => {
    mount();

    act(() => screen.getByText("aurora").click());
    expect(root().dataset.ttBackdrop).toBe("aurora");
    expect(document.querySelector("[data-tt-aurora]")).not.toBeNull();

    act(() => screen.getByText("take-off").click());
    expect(root().dataset.ttBackdrop).toBe("dunes");
    expect(document.querySelector("[data-tt-aurora]")).toBeNull();
    expect(keptLook()).toBeNull();
  });

  it("follows the look another window changes", () => {
    mount();
    const next = JSON.stringify({ glass: { transparency: 0.6 } });

    window.localStorage.setItem(LOOK_STORAGE_KEY, next);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: LOOK_STORAGE_KEY, newValue: next }));
    });
    expect(lookProbe()).toBe("true:0.6:none");

    window.localStorage.removeItem(LOOK_STORAGE_KEY);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: LOOK_STORAGE_KEY, newValue: null }));
    });
    expect(lookProbe()).toBe("true:0.35:dunes");
  });
});
