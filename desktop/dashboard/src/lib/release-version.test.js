import { describe, expect, it } from "vitest";
import { compareReleaseVersions, hasUpdate, parseReleaseVersion } from "./release-version";

describe("parseReleaseVersion", () => {
  it("reads a tag with or without its v, and the fork's first releases", () => {
    expect(parseReleaseVersion("v2.0.0")).toEqual({ base: [2, 0, 0], fork: -1 });
    expect(parseReleaseVersion("2.1.0")).toEqual({ base: [2, 1, 0], fork: -1 });
    expect(parseReleaseVersion("  v1.5.29-fork.1 ")).toEqual({ base: [1, 5, 29], fork: 1 });
    expect(parseReleaseVersion("v1.5.29-fork.12")).toEqual({ base: [1, 5, 29], fork: 12 });
  });

  it.each(["nightly", "latest", "v2", "v2.0", "v2.0.0-fork", "v2.0.0-fork.x", "v2.0.0-beta.1", "v2.0.0.1", "-v2.0.0", "", "  ", null, undefined])(
    "does not make a version of %j",
    (tag) => {
      expect(parseReleaseVersion(tag)).toBeNull();
    },
  );
});

describe("compareReleaseVersions", () => {
  it("orders by the three parts, then by the fork's revision", () => {
    expect(compareReleaseVersions("v2.0.0", "v2.0.1")).toBeLessThan(0);
    expect(compareReleaseVersions("v2.0.0", "v2.1.0")).toBeLessThan(0);
    expect(compareReleaseVersions("v2.0.0", "v3.0.0")).toBeLessThan(0);
    expect(compareReleaseVersions("v1.9.9", "v2.0.0")).toBeLessThan(0);
    expect(compareReleaseVersions("v2.0.1", "v2.0.0")).toBeGreaterThan(0);
    expect(compareReleaseVersions("v2.0.0", "2.0.0")).toBe(0);
    expect(compareReleaseVersions("v1.5.29-fork.1", "v1.5.29-fork.2")).toBeLessThan(0);
    expect(compareReleaseVersions("v1.5.29-fork.2", "v1.5.29-fork.10")).toBeLessThan(0);
    expect(compareReleaseVersions("v1.5.29-fork.1", "v1.5.30")).toBeLessThan(0);
  });

  it("counts a fork revision as newer than the upstream version it carries", () => {
    expect(compareReleaseVersions("v1.5.29", "v1.5.29-fork.1")).toBeLessThan(0);
    expect(compareReleaseVersions("v1.5.29-fork.1", "v2.0.0")).toBeLessThan(0);
  });

  it("calls a tag it cannot read the same as any other, so it is never newer", () => {
    expect(compareReleaseVersions("nightly", "v9.9.9")).toBe(0);
    expect(compareReleaseVersions("v1.0.0", "nightly")).toBe(0);
    expect(compareReleaseVersions(undefined, undefined)).toBe(0);
  });
});

describe("hasUpdate", () => {
  it("is true only for a release newer than the one running", () => {
    expect(hasUpdate("2.0.0", "v2.0.1")).toBe(true);
    expect(hasUpdate("v1.5.29-fork.1", "v2.0.0")).toBe(true);
    expect(hasUpdate("2.0.0", "v2.0.0")).toBe(false);
    expect(hasUpdate("2.0.0", "v1.9.9")).toBe(false);
    expect(hasUpdate("2.0.0", "v1.5.29-fork.2")).toBe(false);
  });

  it("never offers a tag it cannot parse, whichever side it is on", () => {
    expect(hasUpdate("2.0.0", "nightly")).toBe(false);
    expect(hasUpdate("nightly", "v9.0.0")).toBe(false);
    expect(hasUpdate("", "v2.0.1")).toBe(false);
  });
});
