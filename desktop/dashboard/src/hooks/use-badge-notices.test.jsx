import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Looking and saying are stood in for: what the hook does is read off them.
const parts = vi.hoisted(() => ({ looks: [], said: [], news: [] }));
vi.mock("../ui/achievements/badge-notices.js", () => ({
  noteBadges: (...args) => {
    parts.looks.push(args);
    return parts.news;
  },
}));
vi.mock("../ui/achievements/badge-announce.js", () => ({
  announceBadges: (news, options) => {
    parts.said.push({ news, options });
    return true;
  },
}));

import { useBadgeNotices } from "./use-badge-notices.js";

const BADGES = [{ id: "streak", tier: 2 }];

describe("a notice when a badge is earned", () => {
  beforeEach(() => {
    parts.looks = [];
    parts.said = [];
    parts.news = [];
  });

  it("looks at the badges under their key once they are ready", () => {
    const { rerender } = renderHook(({ ready }) => useBadgeNotices(BADGES, { key: "device", ready }), { initialProps: { ready: false } });
    expect(parts.looks).toEqual([]);
    rerender({ ready: true });
    expect(parts.looks).toEqual([["device", BADGES]]);
    expect(parts.said).toEqual([]);
  });

  it("says what looking finds, with the paper where there is no switch to turn it off", () => {
    const news = [{ id: "streak", tier: 2, before: 0 }];
    parts.news = news;
    renderHook(() => useBadgeNotices(BADGES, { key: "account:user-1", ready: true }));
    expect(parts.said).toEqual([{ news, options: { confetti: true } }]);
  });

  it("looks at nothing while not enabled, with no key, or with no list", () => {
    renderHook(() => useBadgeNotices(BADGES, { key: "device", ready: true, enabled: false }));
    renderHook(() => useBadgeNotices(BADGES, { key: null, ready: true }));
    renderHook(() => useBadgeNotices(null, { key: "device", ready: true }));
    expect(parts.looks).toEqual([]);
  });
});
