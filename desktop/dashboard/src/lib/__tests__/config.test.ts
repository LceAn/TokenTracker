import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { siteOrigin, siteUrl } from "../config";

const anonKey = `anon_${"a".repeat(40)}`;
const runtime = (config: Record<string, unknown>) => {
  window.__TOKENTRACKER_RUNTIME_CONFIG__ = { anonKey, ...config } as typeof window.__TOKENTRACKER_RUNTIME_CONFIG__;
};

// The dashboard under test is served from this machine, as the desktop app
// serves it, where the page's own address says nothing about the site.
describe("the site a link leaves the app for", () => {
  beforeEach(() => {
    delete window.__TOKENTRACKER_RUNTIME_CONFIG__;
    vi.stubEnv("VITE_TOKENTRACKER_SITE_URL", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    delete window.__TOKENTRACKER_RUNTIME_CONFIG__;
  });

  it("is the address the app's server names for the server in use", () => {
    runtime({ baseUrl: "https://token-api.example.com", dashboardUrl: "https://boards.example.com/" });
    expect(siteOrigin()).toBe("https://boards.example.com");
    expect(siteUrl("/u/someone")).toBe("https://boards.example.com/u/someone");
  });

  it("is the usual site of the server in use when none is named, or the one named is not an address", () => {
    // The official cloud names none: its dashboard is not another server's.
    runtime({ baseUrl: "https://srctyff5.us-east.insforge.app", dashboardUrl: null });
    expect(siteOrigin()).toBe("https://www.tokentracker.cc");
    runtime({ baseUrl: "https://token-api.lcean.com", dashboardUrl: "not an address" });
    expect(siteOrigin()).toBe("https://token.lcean.com");
  });

  it("is the fork's hosted instance for a server nobody has the site of", () => {
    runtime({ baseUrl: "https://token-api.example.com" });
    expect(siteOrigin()).toBe("https://token.lcean.com");
    expect(siteUrl("u/someone")).toBe("https://token.lcean.com/u/someone");
  });

  it("is the one a deployment baked into its own build, ahead of all of that", () => {
    vi.stubEnv("VITE_TOKENTRACKER_SITE_URL", "https://baked.example/");
    runtime({ baseUrl: "https://token-api.example.com", dashboardUrl: "https://boards.example.com" });
    expect(siteOrigin()).toBe("https://baked.example");
  });
});
