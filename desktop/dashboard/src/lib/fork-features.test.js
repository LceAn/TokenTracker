import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FEATURE_FACTS } from "./feature-facts";
import { FORK_FEATURES, UPSTREAM_PULL_NUMBERS } from "./fork-features";
import { LIMIT_PROVIDER_IDS } from "./limits-providers.js";
import { UPSTREAM_FEATURES } from "./upstream-features";

// The three lists the feature guide is written from, and the numbers it
// quotes. A list that names a line of copy the registry does not have would
// show the key itself; a number that drifted from the list it counts would
// say something that is no longer true.
const dashboard = path.resolve(import.meta.dirname, "..", "..");
const repo = path.resolve(dashboard, "..", "..");

const registryKeys = new Set(
  fs.readFileSync(path.join(dashboard, "src/content/copy.csv"), "utf8")
    .split(/\r?\n/)
    .map((row) => row.split(",")[0]),
);

describe("the fork's additions", () => {
  it("are listed once each, in the order they were built, with copy that exists", () => {
    const ids = FORK_FEATURES.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of FORK_FEATURES) {
      expect(registryKeys.has(item.title), item.title).toBe(true);
      expect(registryKeys.has(item.description), item.description).toBe(true);
      expect(["feature", "fix"]).toContain(item.kind);
      expect(item.platforms.length).toBeGreaterThan(0);
    }
  });

  it("name a platform that exists and, when proposed, one pull request with its recorded state", () => {
    const platforms = ["windows", "macos", "linux", "web"];
    for (const item of FORK_FEATURES) {
      for (const platform of item.platforms) expect(platforms).toContain(platform);
      if (Number.isInteger(item.upstream)) {
        expect(["open", "merged", "closed"]).toContain(item.upstreamState);
      } else {
        expect(item.upstream).toBeNull();
        expect(item.upstreamState).toBeNull();
      }
    }
  });

  it("give the numbers to ask GitHub about, once each and smallest first", () => {
    const proposed = FORK_FEATURES.map((item) => item.upstream).filter((number) => Number.isInteger(number));
    expect(UPSTREAM_PULL_NUMBERS).toEqual([...new Set(proposed)].sort((a, b) => a - b));
    expect(UPSTREAM_PULL_NUMBERS).toEqual(expect.arrayContaining([1079, 1081, 1082, 1084, 1085, 1086, 1195, 1196, 1197]));
  });
});

describe("the original project's features", () => {
  it("are twelve groups, each with copy that exists", () => {
    const ids = UPSTREAM_FEATURES.map((group) => group.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(12);
    for (const group of UPSTREAM_FEATURES) {
      expect(registryKeys.has(`settings.features.upstream.${group.id}.title`)).toBe(true);
      expect(registryKeys.has(`settings.features.upstream.${group.id}.description`)).toBe(true);
    }
  });
});

describe("the numbers the guide quotes", () => {
  it("count the quota providers from the list in this package", () => {
    expect(FEATURE_FACTS.quotaProviders).toBe(LIMIT_PROVIDER_IDS.length);
    expect(FEATURE_FACTS.quotaProviders).toBe(20);
  });

  it("match the tools the landing page lists", () => {
    const html = fs.readFileSync(path.join(dashboard, "index.html"), "utf8");
    const start = html.indexOf("Supported AI coding tools");
    const section = html.slice(start, html.indexOf("<h2", start + 10));
    const tools = [...section.matchAll(/<li><strong>([^<]+)<\/strong>/g)];
    expect(tools).toHaveLength(FEATURE_FACTS.tools);
  });

  it("match the functions a self-hosted server installs", () => {
    const manifest = createRequire(import.meta.url)(path.join(repo, "server/self-host/manifest.cjs"));
    expect(manifest.privateFunctions).toHaveLength(FEATURE_FACTS.functions);
  });
});
