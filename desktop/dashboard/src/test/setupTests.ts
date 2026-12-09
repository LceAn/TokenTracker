import "@testing-library/jest-dom/vitest";
import { JSDOM } from "jsdom";
import { loadCopyLocale } from "../lib/copy";
import { DE_LOCALE, FR_LOCALE, JA_LOCALE, KO_LOCALE, ZH_TW_LOCALE } from "../lib/locale";

// Node 26 ships an experimental global `localStorage` that is undefined
// unless --localstorage-file is provided, and it shadows the one jsdom
// injects (assignment to it silently fails). Redefine it with a real
// storage so lib/hook tests keep working under the jsdom environment.
// The instance's prototype is aligned with the current window's Storage
// so tests that spy on Storage.prototype keep intercepting writes.
const dom = new JSDOM("", { url: "http://localhost/" });
const storage = dom.window.localStorage;
Object.setPrototypeOf(storage, window.Storage.prototype);
Object.defineProperty(globalThis, "localStorage", {
  value: storage,
  configurable: true,
});

// Five languages are chunks outside the entry and load on demand in the built
// app (lib/copy). Tests switch language with plain synchronous calls, so their
// catalogs are brought in before the first test runs and are always at hand.
await Promise.all([ZH_TW_LOCALE, JA_LOCALE, KO_LOCALE, DE_LOCALE, FR_LOCALE].map((locale) => loadCopyLocale(locale)));
