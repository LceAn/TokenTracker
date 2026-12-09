import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { useLocale } from "../../../hooks/useLocale.js";
import { copy, setCopyLocale } from "../../../lib/copy";
import { EN_LOCALE, JA_LOCALE, LOCALE_STORAGE_KEY, ZH_CN_LOCALE } from "../../../lib/locale";
import zhCore from "../../../content/i18n/zh/core.json";
import jaCore from "../../../content/i18n/ja/core.json";
import { LocaleProvider } from "../LocaleProvider.jsx";

// Four languages are chunks outside the entry chunk (lib/copy). Whether a
// language's catalog is in memory, and when an absent one arrives, is decided
// here, so the provider's handling of the time in between can be followed.
const catalogs = vi.hoisted(() => ({ arrived: false, pending: [], loaded: vi.fn(), load: vi.fn() }));

vi.mock("../../../lib/copy", async (importOriginal) => ({
  ...(await importOriginal()),
  isCopyLocaleLoaded: (locale) => catalogs.loaded(locale),
  loadCopyLocale: (locale) => catalogs.load(locale),
}));

const ZH_LANGUAGE_LABEL = zhCore["settings.appearance.language.label"];
const JA_LANGUAGE_LABEL = jaCore["settings.appearance.language.label"];

function createStorage(seed = {}) {
  const store = { ...seed };
  return {
    getItem: (key) => (key in store ? store[key] : null),
    setItem: (key, value) => {
      store[key] = String(value);
    },
    removeItem: (key) => {
      delete store[key];
    },
    clear: () => {
      Object.keys(store).forEach((key) => delete store[key]);
    },
  };
}

function LocaleProbe() {
  const { setLocale } = useLocale();

  return (
    <>
      <span data-testid="language-label">{copy("settings.appearance.language.label")}</span>
      <button type="button" onClick={() => setLocale(JA_LOCALE)}>
        {JA_LOCALE}
      </button>
      <button type="button" onClick={() => setLocale(ZH_CN_LOCALE)}>
        {ZH_CN_LOCALE}
      </button>
    </>
  );
}

// Japanese is the language whose catalog is "still on its way": every other
// one is in memory from the start, as English and Simplified Chinese are in
// the entry chunk.
function japaneseCatalogArrives() {
  const request = catalogs.pending.shift();
  if (!request) throw new Error("the page did not ask for the Japanese catalog");
  request.resolve();
}

beforeEach(() => {
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: createStorage({ [LOCALE_STORAGE_KEY]: EN_LOCALE }),
  });
  document.documentElement.lang = "";
  setCopyLocale(EN_LOCALE);
  catalogs.arrived = false;
  catalogs.pending = [];
  catalogs.loaded.mockImplementation((locale) => locale !== JA_LOCALE || catalogs.arrived);
  catalogs.load.mockImplementation((locale) => {
    if (locale !== JA_LOCALE || catalogs.arrived) return Promise.resolve();
    let resolve;
    const promise = new Promise((done) => { resolve = done; });
    catalogs.pending.push({ resolve });
    return promise.then(() => {
      catalogs.arrived = true;
    });
  });
});

it("keeps the page in its language until the new language's catalog has arrived, then changes in one step", async () => {
  const user = userEvent.setup();

  render(
    <LocaleProvider>
      <LocaleProbe />
    </LocaleProvider>,
  );
  expect(screen.getByTestId("language-label")).toHaveTextContent("Language");

  await act(async () => {
    await user.click(screen.getByRole("button", { name: JA_LOCALE }));
  });
  // On its way: no text has passed through another language on the way.
  expect(screen.getByTestId("language-label")).toHaveTextContent("Language");
  expect(document.documentElement.lang).toBe("en");
  expect(catalogs.pending).toHaveLength(1);

  await act(async () => {
    japaneseCatalogArrives();
  });

  expect(screen.getByTestId("language-label")).toHaveTextContent(JA_LANGUAGE_LABEL);
  expect(document.documentElement.lang).toBe("ja");
});

it("does not let a late catalog overtake a language chosen after it was asked for", async () => {
  const user = userEvent.setup();

  render(
    <LocaleProvider>
      <LocaleProbe />
    </LocaleProvider>,
  );

  await act(async () => {
    await user.click(screen.getByRole("button", { name: JA_LOCALE }));
  });
  await act(async () => {
    await user.click(screen.getByRole("button", { name: ZH_CN_LOCALE }));
  });
  expect(screen.getByTestId("language-label")).toHaveTextContent(ZH_LANGUAGE_LABEL);

  await act(async () => {
    japaneseCatalogArrives();
  });
  expect(screen.getByTestId("language-label")).toHaveTextContent(ZH_LANGUAGE_LABEL);
  expect(document.documentElement.lang).toBe("zh-CN");

  // Its catalog is in memory now: Japanese switches at once, like any other language.
  await act(async () => {
    await user.click(screen.getByRole("button", { name: JA_LOCALE }));
  });
  expect(screen.getByTestId("language-label")).toHaveTextContent(JA_LANGUAGE_LABEL);
  expect(catalogs.pending).toHaveLength(0);
});

it("opens in English for a language chosen before this visit whose catalog is still on its way, then switches to it", async () => {
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: createStorage({ [LOCALE_STORAGE_KEY]: JA_LOCALE }),
  });

  render(
    <LocaleProvider>
      <LocaleProbe />
    </LocaleProvider>,
  );
  // Nothing of that language can be shown yet, and nothing is mixed in.
  expect(screen.getByTestId("language-label")).toHaveTextContent("Language");
  expect(document.documentElement.lang).toBe("en");
  expect(catalogs.pending).toHaveLength(1);

  await act(async () => {
    japaneseCatalogArrives();
  });

  expect(screen.getByTestId("language-label")).toHaveTextContent(JA_LANGUAGE_LABEL);
  expect(document.documentElement.lang).toBe("ja");
});
