import { describe, expect, it } from "vitest";
import {
  UPDATE_DEFAULTS,
  intervalMs,
  readUpdatePreferences,
  sourceChain,
  writeUpdatePreference,
} from "./update-preferences";

function storage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

describe("readUpdatePreferences", () => {
  it("answers what the app did before this page existed", () => {
    expect(readUpdatePreferences(storage())).toEqual(UPDATE_DEFAULTS);
    expect(UPDATE_DEFAULTS).toEqual({
      enabled: true,
      autoUpdate: true,
      intervalHours: 6,
      channel: "stable",
      source: "auto",
      whatsNew: true,
    });
  });

  it("reads back what was written", () => {
    const store = storage();
    writeUpdatePreference("enabled", false, store);
    writeUpdatePreference("autoUpdate", false, store);
    writeUpdatePreference("intervalHours", 24, store);
    writeUpdatePreference("channel", "beta", store);
    writeUpdatePreference("source", "gitee", store);
    expect(readUpdatePreferences(store)).toEqual({
      enabled: false,
      autoUpdate: false,
      intervalHours: 24,
      channel: "beta",
      source: "gitee",
      whatsNew: true,
    });
  });

  it("falls back per field when storage holds something else", () => {
    const store = storage({
      "tt.update.enabled": "yes",
      "tt.update.interval": "3",
      "tt.update.channel": "nightly",
      "tt.update.source": "ftp",
    });
    expect(readUpdatePreferences(store)).toEqual(UPDATE_DEFAULTS);
  });
});

describe("intervalMs", () => {
  it("turns hours into milliseconds, and startup into none", () => {
    expect(intervalMs(6)).toBe(6 * 60 * 60 * 1000);
    expect(intervalMs(0)).toBe(0);
    expect(intervalMs("24")).toBe(24 * 60 * 60 * 1000);
  });
});

describe("sourceChain", () => {
  it("asks GitHub first on auto, and only the named source otherwise", () => {
    expect(sourceChain("auto")).toEqual(["github", "gitee"]);
    expect(sourceChain("github")).toEqual(["github"]);
    expect(sourceChain("gitee")).toEqual(["gitee"]);
  });
});
