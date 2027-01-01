import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copy } from "../../lib/copy";
import { ACCENT_PRESETS } from "../../lib/theme/tokens";
import { DEFAULT_LAYOUT, PACK_SCHEMA, parsePack } from "../../lib/theme/pack";
import { parseThemeText, serializeTheme } from "../../lib/theme/schema";
import { MODULE_STORAGE_KEY, THEME_STORAGE_KEY, ThemeSchemaProvider } from "../../ui/foundation/ThemeSchemaProvider.jsx";
import { ThemeGallery } from "./ThemeGallery.jsx";
import { paletteFile } from "./WorkshopEditor.jsx";
import { clearLoginDraft, keepLoginDraft, readLoginDraft } from "./login-draft.js";
import seaSalt from "../../content/themes/sea-salt.json";

const mocks = vi.hoisted(() => ({
  open: vi.fn(), list: vi.fn(), save: vi.fn(), copy: vi.fn(), loggedIn: false, token: async () => "account",
}));
vi.mock("../../lib/api", () => ({ themeGallery: mocks.list }));
vi.mock("../../contexts/InsforgeAuthContext.jsx", () => ({
  useInsforgeAuth: () => ({ signedIn: mocks.loggedIn, getAccessToken: mocks.token }),
}));
vi.mock("../../contexts/LoginModalContext.jsx", () => ({ useLoginModal: () => ({ openLoginModal: mocks.open, isOpen: false }) }));
vi.mock("../../hooks/use-cloud-badges.js", () => ({ useCloudBadges: () => ({ settled:true, achievements:[] }) }));
vi.mock("../../lib/safe-browser", async (importOriginal) => ({ ...(await importOriginal()), safeWriteClipboard:mocks.copy }));
vi.mock("../../ui/share/capture-share-card", () => ({ downloadBlobAsFile:mocks.save }));

const button = key => screen.getByRole("button", { name:copy(key) });
const checked = id => screen.getByRole("checkbox", { name:copy(`studio.${id}`) });
const input = key => screen.getByLabelText(copy(key));
async function mount() {
  const view = render(<ThemeSchemaProvider><ThemeGallery studio /></ThemeSchemaProvider>);
  await screen.findByText(copy("studio.empty"));
  return view;
}
const name = () => input("studio.name");
const preview = () => document.querySelector(".tw-canvas");
const load = data => fireEvent.change(document.querySelector("input[type=file]"), { target:{ files:[{
  text:async()=> JSON.stringify(data), size:1024,
}] } });
const clip = async () => {
  fireEvent.click(button("studio.copy"));
  await screen.findByText(copy("studio.copied"));
  return JSON.parse(mocks.copy.mock.lastCall[0]);
};

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.clearAllMocks();
  mocks.loggedIn=false;
  mocks.list.mockResolvedValue({items:[],more:false});
  mocks.copy.mockResolvedValue(true);
});
afterEach(()=>vi.restoreAllMocks());

describe("interactive theme workshop",()=>{
  it("previews an editable pack immediately and keeps edits separate from applied settings",async()=>{
    await mount();
    expect(name()).toHaveValue(copy("studio.garden"));
    expect(checked("dashboard")).toBeChecked();
    const previous=preview().style.getPropertyValue("--tw-tint");
    fireEvent.click(screen.getByRole("button",{name:ACCENT_PRESETS[4]}));
    expect(preview().style.getPropertyValue("--tw-tint")).not.toBe(previous);
    fireEvent.change(input("settings.theme.look.radius"),{target:{value:"1.55"}});
    fireEvent.change(input("settings.theme.look.transparency"),{target:{value:"0.45"}});
    fireEvent.change(input("themes.typeSize"),{target:{value:"116"}});
    fireEvent.change(input("settings.theme.look.backdrop"),{target:{value:"aurora"}});
    fireEvent.click(button("settings.appearance.theme.dark"));
    expect(preview()).toHaveAttribute("data-mode","dark");
    expect(preview()).toHaveAttribute("data-aurora","true");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(MODULE_STORAGE_KEY)).toBeNull();
    const pack=await clip();
    expect(pack.dashboard.theme.shape.radius).toBe(1.55);
    expect(pack.dashboard.theme.glass.transparency).toBe(0.45);
    expect(pack.dashboard.scale).toBe(116);
    expect(pack.dashboard.theme.colors.light.accent).toBe(ACCENT_PRESETS[4]);
    fireEvent.click(button("studio.apply"));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(MODULE_STORAGE_KEY)).layout.scale).toBe(116);
  });

  it("exports either a full pack or a legacy file with the configured title and credit",async()=>{
    await mount();
    fireEvent.change(name(),{target:{value:"Fern"}});
    fireEvent.change(input("studio.author"),{target:{value:"Studio"}});
    fireEvent.click(button("studio.download"));
    fireEvent.click(button("themes.exportColors"));
    expect(mocks.save.mock.calls.map(call=>call[1])).toEqual(["tt-pack.json","tt-theme.json"]);
    for(const [blob] of mocks.save.mock.calls)expect(blob.type).toBe("application/json");
    for(const theme of [null,seaSalt]){
      const pack=parsePack({schema:PACK_SCHEMA,name:"Fern",author:"Studio",dashboard:{...DEFAULT_LAYOUT,theme,look:{}}});
      const legacy=parseThemeText(serializeTheme(paletteFile(pack))).theme;
      expect(legacy).toMatchObject({schema:"tt-theme/v1",name:"Fern",author:"Studio"});
      expect(parsePack(legacy).dashboard.theme).toEqual(legacy);
    }
  });

  it("edits each palette independently, checks both backgrounds and offers a readable text color",async()=>{
    await mount();
    fireEvent.click(button("themes.colour.edit"));
    const hex = id => screen.getByRole("textbox", { name: copy(`themes.colour.${id}`) + " HEX" });
    const type = (id, value) => {
      fireEvent.change(hex(id), {target:{value}});
      fireEvent.blur(hex(id));
    };
    const lightBg = hex("bg").value;
    type("text", lightBg);
    expect(screen.getByRole("alert")).toBeVisible();
    for(const id of ["studio.download","studio.apply","studio.copy","studio.login"]) expect(button(id)).toBeDisabled();
    expect(screen.queryByText(copy("themes.exportColors"))).toBeNull();
    fireEvent.click(button("themes.colour.fix"));
    expect(screen.queryByRole("alert")).toBeNull();
    type("muted", "789");
    const lightMuted = hex("muted").value;
    type("muted", "invalid");
    expect(hex("muted").value).toBe(lightMuted);
    fireEvent.click(within(document.querySelector(".tw-polarity")).getByRole("button",{name:copy("settings.appearance.theme.dark")}));
    expect(preview()).toHaveAttribute("data-mode", "dark");
    const darkText = hex("text").value;
    type("surface",darkText);
    expect(button("studio.download")).toBeDisabled();
    fireEvent.click(within(document.querySelector(".tw-modes")).getByRole("button",{name:copy("settings.appearance.theme.light")}));
    expect(button("studio.download")).toBeDisabled();
    fireEvent.click(within(screen.getByRole("alert")).getByRole("button"));
    expect(preview()).toHaveAttribute("data-mode","dark");
    fireEvent.click(button("themes.colour.fix"));
    const pack = await clip();
    const theme = paletteFile(pack);
    expect(theme.colors.light.bg.toUpperCase()).toBe(lightBg);
    expect(theme.colors.light.muted.slice(1)).toBe("778899");
    expect(theme.colors.dark.surface.toUpperCase()).toBe(darkText);
    expect(theme.colors.dark.text.toUpperCase()).not.toBe(darkText);
    expect(parseThemeText(serializeTheme(theme)).problems).toHaveLength(0);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it("respects an explicitly selected dark accent when the light palette changes", async () => {
    await mount();
    fireEvent.click(button("settings.appearance.theme.dark"));
    fireEvent.click(screen.getByRole("button", {name: ACCENT_PRESETS[6]}));
    expect(preview().style.getPropertyValue("--tw-tint")).toBe(ACCENT_PRESETS[6]);
    fireEvent.click(button("settings.appearance.theme.light"));
    fireEvent.click(screen.getByRole("button", {name: ACCENT_PRESETS[2]}));
    const { colors } = (await clip()).dashboard.theme;
    expect(colors.light.accent).toBe(ACCENT_PRESETS[2]);
    expect(colors.dark.accent).toBe(ACCENT_PRESETS[6]);
  });

  it("lets guests save a starter without changing the draft or opening sign in", async () => {
    await mount();
    fireEvent.change(name(), {target:{value:"An edit"}});
    fireEvent.click(document.querySelector(".tw-save-example"));
    expect(mocks.save).toHaveBeenCalledWith(expect.any(Blob), "tt-pack.json");
    expect(name()).toHaveValue("An edit");
    expect(mocks.open).not.toHaveBeenCalled();
  });

  it("changes only the selected widget and pet, then resets to the starter",async()=>{
    await mount();
    fireEvent.click(checked("dashboard"));
    expect(screen.queryByText(copy("themes.exportColors"))).toBeNull();
    fireEvent.change(input("studio.bar"),{target:{value:"slim"}});
    fireEvent.click(input("studio.showReset"));
    fireEvent.click(button("studio.pet"));
    fireEvent.click(button("pet.character.ember"));
    fireEvent.change(input("studio.size"),{target:{value:"large"}});
    const pack=await clip();
    expect(pack.dashboard).toBeUndefined();
    expect(pack.widget).toMatchObject({bar:"slim",showReset:false});
    expect(pack.pet).toMatchObject({size:"large",character:"ember"});
    fireEvent.click(checked("pet"));
    fireEvent.click(checked("widget"));
    const menuOnly = await clip();
    expect(menuOnly.menubar).toBeDefined();
    for (const part of ["dashboard","widget","pet"]) expect(menuOnly[part]).toBeUndefined();
    fireEvent.click(checked("menubar"));
    expect(button("studio.download")).toBeDisabled();
    expect(button("studio.apply")).toBeDisabled();
    fireEvent.click(button("themes.reset"));
    expect(checked("dashboard")).toBeChecked();
    expect(checked("pet")).toBeChecked();
  });

  it("retains the draft if an imported palette fails contrast checks and accepts a corrected file",async()=>{
    await mount();
    const low=structuredClone(seaSalt);
    low.colors.light.text=low.colors.light.bg;
    load(low);
    expect(await screen.findByRole("alert")).toHaveTextContent(copy("themes.lowContrast"));
    expect(name()).toHaveValue(copy("studio.garden"));
    load(seaSalt);
    await waitFor(()=>expect(name()).toHaveValue(seaSalt.name));
    expect(checked("widget")).not.toBeChecked();
    expect(checked("pet")).not.toBeChecked();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it("recovers an in-progress selection on return from sign in and never submits it automatically",async()=>{
    const first=await mount();
    fireEvent.change(name(),{target:{value:"Private draft"}});
    fireEvent.click(checked("pet"));
    fireEvent.click(button("studio.login"));
    expect(mocks.open).toHaveBeenCalledWith({nextPath:"/themes"});
    expect(readLoginDraft().name).toBe("Private draft");
    first.unmount();
    mocks.loggedIn=true;
    await mount();
    expect(name()).toHaveValue("Private draft");
    expect(checked("pet")).not.toBeChecked();
    expect(readLoginDraft()).toBeNull();
    expect(button("studio.publish")).toBeEnabled();
    expect(mocks.list).toHaveBeenLastCalledWith("account", undefined, undefined);
    expect(mocks.list.mock.calls.every(call=>!call[1])).toBe(true);
  });

  it("never keeps a private image in the login draft and expires a saved draft",()=>{
    const pack=parsePack(seaSalt);
    const time=Date.now();
    keepLoginDraft(pack);
    vi.spyOn(Date,"now").mockReturnValue(time + 16*60*1000);
    expect(readLoginDraft()).toBeNull();
    clearLoginDraft();
    pack.dashboard.theme.backdrop={kind:"image",image:"https://example.test/private.png"};
    keepLoginDraft(pack);
    expect(readLoginDraft()).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });
});
it("edits a single menu, rejects empty or repeated choices and exports only the configured shortcuts", async () => {
  render(<ThemeSchemaProvider><ThemeGallery starter="window-cat" initialPart="menubar" /></ThemeSchemaProvider>);
  await screen.findByText(copy("studio.menubar"), {selector:".tw-check"});
  expect(checked("menubar")).toBeChecked();
  expect(checked("widget")).not.toBeChecked();
  const first = input("studio.slotOne");
  const second = input("studio.slotTwo");
  expect(first.querySelector('[value="clock"]')).toBeDisabled();
  fireEvent.change(first,{target:{value:"todayTokens"}});
  fireEvent.change(second,{target:{value:"totalCost"}});
  fireEvent.change(input("studio.layout"),{target:{value:"stack"}});
  fireEvent.change(input("studio.skin"),{target:{value:"glass"}});
  const picks = document.querySelector(".tt-menu-picks");
  fireEvent.click(picks.querySelectorAll("button")[3]);
  expect(picks.querySelectorAll("button")[4]).toBeDisabled();
  const pack = await clip();
  expect(pack.widget).toBeUndefined();
  expect(pack.pet).toBeUndefined();
  expect(pack.dashboard).toBeUndefined();
  expect(pack.menubar).toMatchObject({
    items:["todayTokens","totalCost"], layout:"stack", skin:"glass",
    shortcuts:["themes","community","dashboard","leaderboard"],
  });
  const entries = document.querySelectorAll(".tt-shortcut-preview span");
  expect(entries).toHaveLength(4);
  expect(entries[3]).toHaveTextContent(copy("studio.to.leaderboard"));
  expect(mocks.open).not.toHaveBeenCalled();
});

it("can swap just the widget or menu and keep other modules and custom metadata",async()=>{
  await mount();
  fireEvent.change(name(),{target:{value:"Calm space"}});
  fireEvent.click(button("studio.widget"));
  fireEvent.change(input("studio.swap"),{target:{value:"postcard"}});
  fireEvent.click(button("studio.menubar"));
  fireEvent.change(input("studio.swap"),{target:{value:"terminal"}});
  const pack = await clip();
  expect(pack.name).toBe("Calm space");
  expect(pack.widget).toMatchObject({kind:"calendar",layout:"square",skin:"outline"});
  expect(pack.menubar.items).toEqual(["codex5h","claude5h"]);
  expect(pack.pet.character).toBe("sprout");
  expect(pack.dashboard.font).toBe("serif");
});
