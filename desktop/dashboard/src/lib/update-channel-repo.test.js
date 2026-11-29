import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { normalizeCustomRepo } from "./update-channel-repo";

beforeEach(() => {});
afterEach(() => vi.clearAllMocks());

it.each([
  ["someone/TokenTracker-Build", "someone/TokenTracker-Build"],
  ["  Someone/tokentracker-build  ", "Someone/tokentracker-build"],
  ["someone/TokenTracker-Build/", "someone/TokenTracker-Build"],
  ["someone/TokenTracker-Build//", "someone/TokenTracker-Build"],
  ["github.com/someone/TokenTracker-Build", "someone/TokenTracker-Build"],
  ["https://github.com/someone/TokenTracker-Build", "someone/TokenTracker-Build"],
  ["http://github.com/someone/TokenTracker-Build/", "someone/TokenTracker-Build"],
  ["https://GitHub.com/someone/TokenTracker-Build.git", "someone/TokenTracker-Build"],
  ["a-b/c.d_e-f", "a-b/c.d_e-f"],
])("reads %s as %s", (input, repo) => {
  expect(normalizeCustomRepo(input)).toEqual({ repo });
});

it.each([
  [null, "shape"], ["", "shape"], ["   ", "shape"],
  ["someone", "shape"], ["someone/", "shape"], ["/TokenTracker-Build", "shape"],
  ["someone/TokenTracker-Build/extra", "shape"], ["someone/TokenTracker-Build/releases", "shape"],
  ["https://github.com/someone/TokenTracker-Build/releases/latest", "shape"],
  ["https://github.com/someone/TokenTracker-Build/.git", "shape"],
  ["gitlab.com/someone/TokenTracker-Build", "shape"],
  ["-someone/Repo", "shape"], ["someone-/Repo", "shape"], ["someone/...", "shape"],
  [`someone/${"r".repeat(101)}`, "shape"], [`someone/${"r".repeat(400)}`, "shape"],
  ["ftp://github.com/someone/TokenTracker-Build", "not_github"],
  ["https://gitlab.com/someone/TokenTracker-Build", "not_github"],
])("has nothing to follow in %j (%s)", (input, error) => {
  expect(normalizeCustomRepo(input)).toEqual({ error });
});

it.each(["xiufengsun/TokenTracker", "LceAn/TokenTracker", "https://github.com/lcean/tokentracker"])(
  "leaves %s to the list, where it is a channel of its own",
  (input) => {
    expect(normalizeCustomRepo(input)).toEqual({ error: "builtin" });
  },
);
