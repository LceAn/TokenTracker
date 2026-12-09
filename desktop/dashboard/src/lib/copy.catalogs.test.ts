import { afterEach, describe, expect, it, vi } from "vitest";
import { DE_LOCALE, EN_LOCALE, FR_LOCALE, JA_LOCALE, KO_LOCALE, ZH_CN_LOCALE, ZH_TW_LOCALE } from "./locale";

// English (the registry) and Simplified Chinese are part of the entry chunk;
// the other five languages are chunks of their own that load on request. A
// fresh copy module is what the built page starts from, so each case takes one.
type CopyModule = typeof import("./copy");

const KEY = "settings.appearance.language.label";
const ON_DEMAND = [
  [ZH_TW_LOCALE, "zh-TW"],
  [JA_LOCALE, "ja"],
  [KO_LOCALE, "ko"],
  [DE_LOCALE, "de"],
  [FR_LOCALE, "fr"],
] as const;

async function freshCopyModule(): Promise<CopyModule> {
  vi.resetModules();
  return import("./copy");
}

afterEach(() => {
  for (const [, dir] of ON_DEMAND) vi.doUnmock(`./copy-catalogs/${dir}.js`);
  vi.resetModules();
});

describe("copy catalogs outside the entry chunk", () => {
  it("has English and Simplified Chinese at hand and nothing else loaded", async () => {
    const copyModule = await freshCopyModule();

    expect(copyModule.isCopyLocaleLoaded(EN_LOCALE)).toBe(true);
    expect(copyModule.isCopyLocaleLoaded(ZH_CN_LOCALE)).toBe(true);
    for (const [locale] of ON_DEMAND) expect(copyModule.isCopyLocaleLoaded(locale)).toBe(false);

    copyModule.setCopyLocale(ZH_CN_LOCALE);
    expect(copyModule.copy(KEY)).toBe("语言");
    copyModule.setCopyLocale(EN_LOCALE);
    expect(copyModule.copy(KEY)).toBe("Language");
  });

  it.each(ON_DEMAND)("answers %s in English until its catalog is in memory, then in %s", async (locale, dir) => {
    const copyModule = await freshCopyModule();
    const { default: core } = await import(`../content/i18n/${dir}/core.json`);

    copyModule.setCopyLocale(locale);
    expect(copyModule.getCopyLocale()).toBe(locale);
    expect(copyModule.copy(KEY)).toBe("Language");

    await copyModule.loadCopyLocale(locale);

    expect(copyModule.isCopyLocaleLoaded(locale)).toBe(true);
    expect(core[KEY]).not.toBe("Language");
    expect(copyModule.copy(KEY)).toBe(core[KEY]);
  });

  it("asks for a language once while it is on its way, and not again once it is in memory", async () => {
    const copyModule = await freshCopyModule();

    const first = copyModule.loadCopyLocale(JA_LOCALE);
    expect(copyModule.loadCopyLocale(JA_LOCALE)).toBe(first);
    expect(copyModule.loadCopyLocale(KO_LOCALE)).not.toBe(first);
    await Promise.all([first, copyModule.loadCopyLocale(KO_LOCALE), copyModule.loadCopyLocale(ZH_TW_LOCALE), copyModule.loadCopyLocale(DE_LOCALE), copyModule.loadCopyLocale(FR_LOCALE)]);

    expect(copyModule.isCopyLocaleLoaded(JA_LOCALE)).toBe(true);
    expect(copyModule.isCopyLocaleLoaded(KO_LOCALE)).toBe(true);
    expect(copyModule.isCopyLocaleLoaded(ZH_TW_LOCALE)).toBe(true);
    expect(copyModule.isCopyLocaleLoaded(DE_LOCALE)).toBe(true);
    expect(copyModule.isCopyLocaleLoaded(FR_LOCALE)).toBe(true);
  });

  it("settles for a language it has no catalog for, without loading anything", async () => {
    const copyModule = await freshCopyModule();

    await expect(copyModule.loadCopyLocale(EN_LOCALE)).resolves.toBeUndefined();
    await expect(copyModule.loadCopyLocale(ZH_CN_LOCALE)).resolves.toBeUndefined();
    copyModule.setCopyLocale("not-a-language");
    expect([EN_LOCALE]).toContain(copyModule.getCopyLocale());
    expect(copyModule.copy(KEY)).toBe("Language");
  });
});

describe("a catalog that could not be loaded", () => {
  it("leaves the page in English, and the next call asks for the catalog again", async () => {
    const copyModule = await freshCopyModule();
    const KOREAN_LABEL = "언어";
    let attempts = 0;
    vi.doMock("./copy-catalogs/ko.js", () => {
      attempts += 1;
      if (attempts === 1) return Promise.reject(new Error("chunk unavailable"));
      return Promise.resolve({ default: { [KEY]: KOREAN_LABEL } });
    });

    copyModule.setCopyLocale(KO_LOCALE);
    await expect(copyModule.loadCopyLocale(KO_LOCALE)).resolves.toBeUndefined();
    expect(attempts).toBe(1);
    expect(copyModule.isCopyLocaleLoaded(KO_LOCALE)).toBe(false);
    expect(copyModule.copy(KEY)).toBe("Language");

    await copyModule.loadCopyLocale(KO_LOCALE);

    expect(attempts).toBe(2);
    expect(copyModule.copy(KEY)).toBe(KOREAN_LABEL);
  });
});
