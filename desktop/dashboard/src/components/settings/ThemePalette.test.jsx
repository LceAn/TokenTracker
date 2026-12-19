import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copy } from "../../lib/copy";
import { BUILT_IN_THEMES } from "../../content/themes/built-ins.js";
import { parseThemeText, serializeTheme } from "../../lib/theme/schema";
import { ACCENT_PRESETS, toneOf } from "../../lib/theme/tokens";
import { THEME_STORAGE_KEY, ThemeSchemaProvider } from "../../ui/foundation/ThemeSchemaProvider.jsx";
import { ThemePalette } from "./ThemePalette.jsx";

// This fork: the Theme page under Settings, Appearance, on the provider that
// puts a theme on the page. What is worn is read from the page's style
// element and from the browser's storage.
const showToastMock = vi.hoisted(() => vi.fn());
const downloadMock = vi.hoisted(() => vi.fn());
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
  return render(<ThemeSchemaProvider><ThemePalette /></ThemeSchemaProvider>);
}

beforeEach(() => {
  window.localStorage.clear();
  showToastMock.mockReset();
  downloadMock.mockReset();
});

afterEach(cleanup);

describe("ThemePalette (this fork)", () => {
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

  it("brings a theme in from a file", async () => {
    mount();

    // A file as a browser hands it over: its text can be read. (The test
    // document's files cannot, so the reading is put on this one.)
    const file = new File(["held"], "graphite.json", { type: "application/json" });
    file.text = async () => JSON.stringify(builtIn("graphite"));
    await act(async () => {
      fireEvent.change(document.querySelector('input[type="file"]'), { target: { files: [file] } });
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
