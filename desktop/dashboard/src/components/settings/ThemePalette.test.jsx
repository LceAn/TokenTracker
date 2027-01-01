import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copy } from "../../lib/copy";
import { BUILT_IN_THEMES } from "../../content/themes/built-ins.js";
import { parseThemeText, serializeTheme } from "../../lib/theme/schema";
import { LOOK_STORAGE_KEY } from "../../lib/theme/look";
import { ACCENT_PRESETS, toneOf } from "../../lib/theme/tokens";
import { THEME_STORAGE_KEY, ThemeSchemaProvider } from "../../ui/foundation/ThemeSchemaProvider.jsx";
import { GlassSettingsPage, ThemePalette } from "./ThemePalette.jsx";

// This fork: the Theme page under Settings, Appearance, on the provider that
// puts a theme on the page. What is worn is read from the page's style
// element and from the browser's storage.
const showToastMock = vi.hoisted(() => vi.fn());
const downloadMock = vi.hoisted(() => vi.fn());
// This fork: three of the themes that come with the app ask for a badge before
// they may be worn. The account here is signed in and holds all three, unless
// a test says otherwise; what it holds is the badges hook's to say.
const held = vi.hoisted(() => ({ badges: [], signedIn: true, settled: true }));
vi.mock("../../hooks/use-cloud-badges.js", () => ({
  useCloudBadges: () => ({ status: held.settled ? "ready" : "loading", achievements: held.badges, signedIn: held.signedIn, settled: held.settled, withheld: [] }),
}));
vi.mock("../../ui/components/Toast.jsx", () => ({ showToast: showToastMock }));
vi.mock("../../ui/share/capture-share-card", () => ({ downloadBlobAsFile: downloadMock }));

const DRAFT_KEY = "tt.theme.customizer.v1";
const worn = () => JSON.parse(window.localStorage.getItem(THEME_STORAGE_KEY));
const styleText = () => document.getElementById("tt-theme")?.textContent || "";
const card = (name) => screen.getByRole("button", { name });
const builtIn = (id) => parseThemeText(JSON.stringify(BUILT_IN_THEMES.find((theme) => theme.id === id))).theme;
// Two of the accents the page offers, by where they stand in that row.
const violet = ACCENT_PRESETS[2];
const ember = ACCENT_PRESETS[5];

function mount() {
  return render(<ThemeSchemaProvider><ThemePalette /><GlassSettingsPage /></ThemeSchemaProvider>);
}

const EARNS_ALL = [{ id: "streak", tier: 2 }, { id: "veteran", tier: 1 }, { id: "token_titan", tier: 2 }];
const lockOn = (name) => card(copy(`settings.theme.name.${name}`));
// A theme's card while it is shut: its name carries what opens it after a full stop.
const shutCard = (name) => screen.getByRole("button", { name: new RegExp(`^${copy(`settings.theme.name.${name}`)}\\. `) });

beforeEach(() => {
  window.localStorage.clear();
  showToastMock.mockReset();
  downloadMock.mockReset();
  held.badges = EARNS_ALL;
  held.signedIn = true;
  held.settled = true;
});

afterEach(cleanup);

describe("ThemePalette (this fork)", () => {
  it("persists the Material desktop independently and restores glass and the backdrop", async () => {
    const user = userEvent.setup();
    const view = mount();
    await user.click(card(copy("settings.theme.name.sea-salt")));
    await user.click(card(copy("settings.theme.look.backdrop_aurora")));
    const savedLook = localStorage.getItem(LOOK_STORAGE_KEY);
    await user.click(card("Material desktop"));
    expect(card("Material desktop")).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.dataset.ttSurfaces).toBe("on");
    expect(document.querySelector("[data-tt-aurora]")).toBeTruthy();
    expect(localStorage.getItem(LOOK_STORAGE_KEY)).toBe(savedLook);
    expect(worn().id).toBe("sea-salt");
    view.unmount();
    mount();
    expect(document.documentElement.dataset.ttStyle).toBe("material");
    await user.click(card("Standard"));
    expect(document.documentElement.dataset.ttSurfaces).toBe("on");
    expect(document.querySelector("[data-tt-aurora]")).toBeTruthy();
    await user.click(card("Material desktop"));
    await user.click(card(copy("settings.theme.default_name")));
    expect(card("Material desktop")).toHaveAttribute("aria-pressed", "true");
    expect(worn()).toBeNull();
  });

  it("offers the default look and the themes that come with the app, the default marked as worn", () => {
    mount();

    for (const id of ["sea-salt", "amber", "violet", "sakura", "graphite"]) {
      expect(card(copy(`settings.theme.name.${id}`))).toHaveAttribute("aria-pressed", "false");
    }
    expect(card(copy("settings.theme.default_name"))).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(copy("settings.theme.default_hint"))).toBeTruthy();
    expect(styleText()).toBe("");
  });

  it("wears a theme when its card is chosen, the whole page with it, and takes it off at the default", async () => {
    mount();
    const user = userEvent.setup();

    await user.click(card(copy("settings.theme.name.sea-salt")));

    expect(worn().id).toBe("sea-salt");
    expect(styleText()).toContain("  --tt-rgb-oai-brand-600: 2 132 199;");
    expect(card(copy("settings.theme.name.sea-salt"))).toHaveAttribute("aria-pressed", "true");
    expect(card(copy("settings.theme.default_name"))).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText(copy("settings.theme.wearing", { name: copy("settings.theme.name.sea-salt") }))).toBeTruthy();

    await user.click(card(copy("settings.theme.default_name")));

    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(styleText()).toBe("");
  });

  it("makes a theme of one's own from an accent, worn at once and kept, with a card while it is worn", async () => {
    mount();
    const user = userEvent.setup();

    await user.click(card(violet));

    expect(worn().id).toBe("my-accent");
    expect(worn().colors.light.accent).toBe(violet);
    expect(worn().name).toBe(copy("settings.theme.custom_name"));
    expect(styleText()).not.toBe("");
    expect(card(copy("settings.theme.custom_name"))).toHaveAttribute("aria-pressed", "true");
    expect(card(violet)).toHaveAttribute("aria-pressed", "true");
    // And the accent it was started from can be changed to any colour.
    expect(screen.getByLabelText(copy("settings.theme.accent_pick"))).toBeTruthy();
  });

  it("commits a hex accent on Enter or blur, preserving the last good value on invalid input or Escape", async () => {
    const user = userEvent.setup({ delay: null });
    mount();
    const field = () => screen.getByRole("textbox", { name: copy("settings.theme.hex") });
    await user.click(field());
    const shorthand = "48C";
    const expanded = "#" + Array.from(shorthand.toLowerCase(), (digit) => digit.repeat(2)).join("");
    await user.keyboard(shorthand + "{Enter}");
    expect(field()).toHaveFocus();
    expect(worn().colors.light.accent).toBe(expanded);
    await user.click(field());
    await user.keyboard("nope{Enter}");
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(field()).toHaveAccessibleDescription(copy("settings.theme.hex_invalid"));
    expect(worn().colors.light.accent).toBe(expanded);
    await user.keyboard("{Escape}");
    expect(field()).toHaveValue(expanded);
    await user.clear(field());
    await user.type(field(), violet.toUpperCase());
    await user.tab();
    expect(worn().colors.light.accent).toBe(violet);
  });

  it("remembers the accent and the tone chosen for a theme of one's own", async () => {
    mount();
    const user = userEvent.setup();

    await user.click(card(ember));
    await user.click(card(copy("settings.theme.tone.warm")));

    expect(JSON.parse(window.localStorage.getItem(DRAFT_KEY))).toEqual({ accent: ember, tone: "warm" });
    expect(worn().id).toBe("my-accent");
    expect(toneOf(worn())).toBe("warm");

    cleanup();
    mount();

    expect(card(ember)).toHaveAttribute("aria-pressed", "true");
    expect(card(copy("settings.theme.tone.warm"))).toHaveAttribute("aria-pressed", "true");
  });

  it("says what is the matter with a theme pasted in, and changes nothing", async () => {
    mount();
    const user = userEvent.setup();

    await user.click(card(copy("settings.theme.import_paste")));
    const dialog = screen.getByRole("dialog", { name: copy("settings.theme.import_paste") });
    await user.click(within(dialog).getByRole("textbox", { name: copy("settings.theme.paste_area") }));
    await user.paste('{"schema":"tt-theme/v2","id":"Sea Salt","name":"","colors":{}}');
    await user.click(within(dialog).getByRole("button", { name: copy("settings.theme.import_apply") }));

    const alert = within(dialog).getByRole("alert");
    for (const said of [
      copy("settings.theme.problem.schema"),
      copy("settings.theme.problem.id"),
      copy("settings.theme.problem.name"),
      copy("settings.theme.problem.missing", { path: "colors.light.accent" }),
    ]) {
      expect(alert).toHaveTextContent(said);
    }
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(styleText()).toBe("");
  });

  it("wears a theme pasted in when it is one", async () => {
    mount();
    const user = userEvent.setup();

    await user.click(card(copy("settings.theme.import_paste")));
    await user.click(screen.getByRole("textbox", { name: copy("settings.theme.paste_area") }));
    await user.paste(JSON.stringify(builtIn("amber")));
    await user.click(screen.getByRole("button", { name: copy("settings.theme.import_apply") }));

    await waitFor(() => expect(worn().id).toBe("amber"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(showToastMock).toHaveBeenCalledWith(expect.objectContaining({
      title: copy("settings.theme.imported", { name: "Amber" }),
    }));
  });

  it("reviews a pasted pack before applying only its selected parts", async () => {
    mount();
    const user = userEvent.setup();
    await user.click(card(copy("settings.theme.name.graphite")));
    const pack = { schema: "tt-pack/v1", name: "Rain", widget: { bar: "slim", accent: "auto", showReset: false },
      dashboard: { font: "mono", cards: "flat", scale: 115, theme: builtIn("sakura") } };
    await user.click(card(copy("settings.theme.import_paste")));
    await user.click(screen.getByRole("textbox", { name: copy("settings.theme.paste_area") }));
    await user.paste(JSON.stringify(pack));
    await user.click(card(copy("settings.theme.import_apply")));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(worn().id).toBe("graphite");
    expect(screen.getByLabelText(copy("studio.showReset"))).not.toBeChecked();
    await user.click(screen.getByLabelText(copy("studio.dashboard")));
    await user.click(card(copy("studio.apply")));
    expect(worn().id).toBe("graphite");
    expect(document.documentElement.dataset.ttFont).toBe("system");
    await user.click(card(copy("studio.download")));
    expect(downloadMock).toHaveBeenCalledTimes(1);
  });

  it("brings a theme in from a file", async () => {
    mount();

    // A file as a browser hands it over: its text can be read. (The test
    // document's files cannot, so the reading is put on this one.)
    const file = new File(["held"], "graphite.json", { type: "application/json" });
    file.text = async () => JSON.stringify(builtIn("graphite"));
    await act(async () => {
      fireEvent.change(document.querySelector('input[accept="application/json,.json"]'), { target: { files: [file] } });
    });

    expect(worn().id).toBe("graphite");
  });

  it("gives a theme out, as its file or its code, only while one is worn", async () => {
    mount();
    const user = userEvent.setup();

    expect(card(copy("settings.theme.export_file"))).toBeDisabled();
    expect(card(copy("settings.theme.export_copy"))).toBeDisabled();
    expect(screen.getByText(copy("settings.theme.export_none"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: copy("settings.theme.reset") })).toBeNull();

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await user.click(card(copy("settings.theme.name.sakura")));

    expect(card(copy("settings.theme.export_file"))).not.toBeDisabled();
    expect(screen.getByText(copy("settings.theme.export_hint"))).toBeTruthy();

    await user.click(card(copy("settings.theme.export_copy")));
    expect(writeText).toHaveBeenCalledWith(serializeTheme(builtIn("sakura")));
    expect(showToastMock).toHaveBeenCalledWith(expect.objectContaining({ title: copy("settings.theme.copied") }));

    await user.click(card(copy("settings.theme.export_file")));
    expect(downloadMock).toHaveBeenCalledTimes(1);

    expect(screen.getByRole("button", { name: copy("settings.theme.reset") })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: copy("settings.theme.reset") }));
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(card(copy("settings.theme.default_name"))).toHaveAttribute("aria-pressed", "true");
  });
});

describe("themes that ask for a badge (this fork)", () => {
  it("marks a theme the account has not earned, says on its card what opens it, and chooses nothing when it is pressed", async () => {
    held.badges = [{ id: "veteran", tier: 1 }];
    mount();
    const user = userEvent.setup();

    const amber = shutCard("amber");
    expect(amber).toHaveAttribute("aria-disabled", "true");
    // The sentence is the card's name and its tip; the card itself carries only the badge and the tier, it being narrow.
    expect(amber.getAttribute("aria-label")).toBe(`${copy("settings.theme.name.amber")}. ${copy("settings.theme.unlock.with", { badge: copy("achievements.badge.streak.name"), tier: copy("achievements.tier.silver") })}`);
    expect(amber.getAttribute("title")).toBe(copy("settings.theme.unlock.with", { badge: copy("achievements.badge.streak.name"), tier: copy("achievements.tier.silver") }));
    expect(amber).toHaveTextContent(`${copy("achievements.badge.streak.name")} · ${copy("achievements.tier.silver")}`);
    expect(amber).not.toHaveTextContent(copy("settings.theme.unlock.with", { badge: copy("achievements.badge.streak.name"), tier: copy("achievements.tier.silver") }));
    expect(shutCard("violet")).toHaveAttribute("aria-disabled", "true");
    expect(lockOn("sakura")).not.toHaveAttribute("aria-disabled");
    // The two that ask nothing are open to everybody.
    for (const id of ["sea-salt", "graphite"]) expect(lockOn(id)).not.toHaveAttribute("aria-disabled");
    expect(card(copy("settings.theme.default_name"))).not.toHaveAttribute("aria-disabled");
    expect(screen.getByText(copy("settings.theme.unlock.note"))).toBeTruthy();

    await user.click(amber);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(styleText()).toBe("");
  });

  it("says that nobody is signed in, and what to earn, before the rest", () => {
    held.badges = [];
    held.signedIn = false;
    mount();
    expect(shutCard("amber").getAttribute("aria-label")).toBe(`${copy("settings.theme.name.amber")}. ${copy("settings.theme.unlock.sign_in", { badge: copy("achievements.badge.streak.name"), tier: copy("achievements.tier.silver") })}`);
  });

  it("says nothing is shut until the account's badges are brought, so an earned theme does not grey for a moment", () => {
    held.badges = [];
    held.settled = false;
    mount();
    expect(lockOn("amber")).not.toHaveAttribute("aria-disabled");
    expect(screen.queryByText(copy("settings.theme.unlock.note"))).toBeNull();
  });

  it("wears them like any other once the badge is held", async () => {
    mount();
    const user = userEvent.setup();
    for (const id of ["amber", "violet", "sakura"]) expect(lockOn(id)).not.toHaveAttribute("aria-disabled");
    expect(screen.queryByText(copy("settings.theme.unlock.note"))).toBeNull();
    await user.click(lockOn("amber"));
    expect(worn().id).toBe("amber");
  });

  it("refuses a theme of the app's own pasted in while it is shut, and says what opens it", async () => {
    held.badges = [];
    mount();
    const user = userEvent.setup();

    await user.click(card(copy("settings.theme.import_paste")));
    await user.click(screen.getByRole("textbox", { name: copy("settings.theme.paste_area") }));
    await user.paste(JSON.stringify(builtIn("amber")));
    await user.click(screen.getByRole("button", { name: copy("settings.theme.import_apply") }));

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(copy("settings.theme.problem.locked", { badge: copy("achievements.badge.streak.name"), tier: copy("achievements.tier.silver") }));
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(styleText()).toBe("");
  });

  it("wears a theme brought in whatever an unlock in it says: only the app's own can ask", async () => {
    held.badges = [];
    mount();
    const user = userEvent.setup();
    const outsider = { ...builtIn("amber"), id: "my-amber", unlock: { badge: "streak", tier: 4 } };

    await user.click(card(copy("settings.theme.import_paste")));
    await user.click(screen.getByRole("textbox", { name: copy("settings.theme.paste_area") }));
    await user.paste(JSON.stringify(outsider));
    await user.click(screen.getByRole("button", { name: copy("settings.theme.import_apply") }));

    expect(worn().id).toBe("my-amber");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("the glass and the corners on the Theme page (this fork)", () => {
  const kept = () => JSON.parse(window.localStorage.getItem(LOOK_STORAGE_KEY) || "null");
  const slider = (name) => screen.getByRole("slider", { name });
  const move = (name, value) => fireEvent.change(slider(name), { target: { value } });

  it("resets just the sliders and undoes that reset without replacing switches or the wallpaper", async () => {
    const user = userEvent.setup({ delay: null });
    mount();
    const restore = copy("settings.theme.look.restore");
    expect(card(restore)).toBeDisabled();
    await user.click(card(copy("settings.theme.look.backdrop_aurora")));
    await user.click(screen.getByRole("switch", { name: copy("settings.theme.look.surfaces") }));
    move(copy("settings.theme.look.blur"), "35");
    move(copy("settings.theme.look.radius"), "58");
    move(copy("settings.theme.look.liquid"), "158");
    const before = kept();
    await user.click(card(restore));
    expect(kept().glass).toMatchObject({ blur: 18, surfaces: false, refraction: 1 });
    expect(kept().shape.radius).toBe(1);
    expect(kept().backdrop).toEqual(before.backdrop);
    await user.click(card(copy("settings.theme.look.undo")));
    expect(kept()).toEqual(before);
  });

  it("clears invalid numeric drafts when restoring other sliders", async () => {
    const user = userEvent.setup({ delay: null });
    mount();
    const name = copy("settings.theme.look.number", { label: copy("settings.theme.look.blur") });
    move(copy("settings.theme.look.radius"), "42");
    await user.clear(screen.getByRole("spinbutton", { name }));
    await user.keyboard("80{Enter}");
    expect(screen.getByRole("alert")).toBeVisible();
    await user.click(card(copy("settings.theme.look.restore")));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("spinbutton", { name })).toHaveValue(18);
    await user.click(card(copy("settings.theme.look.undo")));
    expect(slider(copy("settings.theme.look.radius"))).toHaveValue("42");
  });

  it("can carry a custom backdrop and glass through built-in and default color changes", async () => {
    const user = userEvent.setup({ delay: null });
    mount();
    await user.click(card(copy("settings.theme.look.backdrop_aurora")));
    move(copy("settings.theme.look.blur"), "28");
    await user.click(screen.getByRole("switch", { name: copy("settings.theme.lockMaterial") }));
    await user.click(card(copy("settings.theme.name.sea-salt")));
    expect(kept().glass.blur).toBe(28);
    await user.click(card(copy("settings.theme.default_name")));
    expect(kept().backdrop.kind).toBe("aurora");
    expect(slider(copy("settings.theme.look.blur"))).toHaveValue("28");
    localStorage.removeItem("tt.keepSurface.v1");
  });

  it("adjusts and restores glass in Material, preserving the desktop style", async () => {
    const user = userEvent.setup({ delay: null });
    mount();
    move(copy("settings.theme.look.blur"), "33");
    move(copy("settings.theme.look.radius"), "45");
    await user.click(card("Material desktop"));
    await user.click(card(copy("settings.theme.look.restore")));
    expect(kept().glass.blur).toBe(18);
    expect(kept().shape.radius).toBe(1);
    expect(document.documentElement.dataset.ttStyle).toBe("material");
    await user.click(card(copy("settings.theme.look.undo")));
    expect(slider(copy("settings.theme.look.blur"))).toHaveValue("33");
    expect(document.documentElement.dataset.ttSurfaces).toBe("on");
  });

  it("turns the glass of the cards off, and the root of the page says so", async () => {
    mount();
    const user = userEvent.setup();
    expect(document.documentElement.dataset.ttSurfaces).toBe("on");

    await user.click(screen.getByRole("switch", { name: copy("settings.theme.look.surfaces") }));

    expect(document.documentElement.dataset.ttSurfaces).toBe("off");
    expect(kept().glass.surfaces).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it("accepts a precise blur without storing partial, empty or out-of-range values", async () => {
    mount();
    const user = userEvent.setup({ delay: null });
    const label = copy("settings.theme.look.blur");
    const number = screen.getByRole("spinbutton", { name: copy("settings.theme.look.number", { label }) });
    await user.clear(number);
    await user.type(number, "27");
    expect(slider(label)).toHaveValue("18");
    await user.keyboard("{Enter}");
    expect(kept().glass.blur).toBe(27);
    expect(slider(label)).toHaveAttribute("aria-valuetext", copy("settings.theme.look.px", { n: 27 }));
    await user.clear(number);
    await user.keyboard("41{Enter}");
    expect(number).toHaveAttribute("aria-invalid", "true");
    expect(kept().glass.blur).toBe(27);
    await user.keyboard("{Escape}");
    expect(number).toHaveValue(27);
    await user.clear(number);
    await user.tab();
    expect(kept().glass.blur).toBe(27);
    move(label, "0");
    expect(number).toHaveValue(0);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("moves the transparency from its slider, and the page wears the new value at once", () => {
    mount();

    expect(slider(copy("settings.theme.look.transparency"))).toHaveValue("35");
    move(copy("settings.theme.look.transparency"), "70");

    expect(document.getElementById("tt-look").textContent).toContain("  --tt-glass-alpha: 0.7;");
    expect(kept().glass.transparency).toBe(0.7);
  });

  it("moves the liquid strength from its slider, the bend, the rim light and the colour split together", () => {
    mount();

    move(copy("settings.theme.look.liquid"), "150");

    expect(kept().glass.refraction).toBe(1.5);
    expect(kept().glass.rim).toBe(1.5);
    expect(kept().glass.light).toBe(1.5);
    expect(kept().glass.dispersion).toBe(0.18);
  });

  it("starts with dunes and remembers an explicit choice of no backdrop", async () => {
    const user = userEvent.setup();
    const view = mount();
    const dunes = copy("settings.theme.look.backdrop_dunes");
    const none = copy("settings.theme.look.backdrop_none");
    expect(card(dunes)).toHaveAttribute("aria-pressed", "true");
    await user.click(card(none));
    view.unmount();
    mount();
    expect(card(none)).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.dataset.ttBackdrop).toBe("none");
    await user.click(card(dunes));
    expect(kept().backdrop.kind).toBe("dunes");
    expect(document.documentElement.dataset.ttBackdrop).toBe("dunes");
  });

  it("chooses an aurora for the backdrop, and it is drawn behind the page", async () => {
    mount();
    const user = userEvent.setup();
    expect(document.querySelector("[data-tt-aurora]")).toBeNull();

    await user.click(card(copy("settings.theme.look.backdrop_aurora")));

    expect(document.documentElement.dataset.ttBackdrop).toBe("aurora");
    expect(document.querySelector("[data-tt-aurora]")).not.toBeNull();
    // No picture is asked for until the backdrop is one.
    expect(screen.queryByRole("button", { name: copy("settings.theme.look.backdrop_pick") })).toBeNull();
  });

  it("brings a picture in for the backdrop, refuses what is not one, and lets the picture go", async () => {
    mount();
    const user = userEvent.setup();
    await user.click(card(copy("settings.theme.look.backdrop_image")));
    const pick = () => document.querySelector('input[accept^="image/"]');

    const file = new File(["held"], "wall.png", { type: "image/png" });
    fireEvent.change(pick(), { target: { files: [file] } });
    // The picture is read before it is kept.
    await waitFor(() => expect(kept()?.backdrop.image || "").toMatch(/^data:image\/png;base64,/));
    expect(kept().backdrop.kind).toBe("image");
    expect(document.querySelector("[data-tt-backdrop-image] img")).not.toBeNull();
    expect(screen.getByRole("button", { name: copy("settings.theme.look.backdrop_clear") })).toBeTruthy();

    const notAPicture = new File(["held"], "notes.txt", { type: "text/plain" });
    fireEvent.change(pick(), { target: { files: [notAPicture] } });
    await waitFor(() => expect(showToastMock).toHaveBeenCalledWith(expect.objectContaining({ title: copy("settings.theme.look.backdrop_bad_image") })));
    expect(kept().backdrop.image).toMatch(/^data:image\/png;base64,/);

    await user.click(screen.getByRole("button", { name: copy("settings.theme.look.backdrop_clear") }));
    expect(kept().backdrop.image).toBe("");
    expect(screen.getByRole("button", { name: copy("settings.theme.look.backdrop_pick") })).toBeTruthy();
  });

  it("gives a theme out with the glass it is worn with, its colours as the theme's own", async () => {
    mount();
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await user.click(card(copy("settings.theme.name.sakura")));
    move(copy("settings.theme.look.blur"), "30");

    await user.click(card(copy("settings.theme.export_copy")));

    const given = JSON.parse(writeText.mock.calls[0][0]);
    expect(given.glass.blur).toBe(30);
    expect(given.colors).toEqual(builtIn("sakura").colors);
  });

  it("takes the glass of a theme chosen anew, and keeps it when a theme of one's own changes its accent", async () => {
    mount();
    const user = userEvent.setup();
    await user.click(card(violet));
    move(copy("settings.theme.look.transparency"), "70");

    await user.click(card(ember));
    expect(worn().id).toBe("my-accent");
    expect(worn().colors.light.accent).toBe(ember);
    expect(kept().glass.transparency).toBe(0.7);

    await user.click(card(copy("settings.theme.name.graphite")));
    expect(worn().id).toBe("graphite");
    expect(kept()).toBeNull();
  });
});
