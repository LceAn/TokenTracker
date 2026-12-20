import { beforeEach, describe, expect, it, vi } from "vitest";

const { getInsforgeAnonKeyMock, getInsforgeRemoteUrlMock } = vi.hoisted(() => ({
  getInsforgeAnonKeyMock: vi.fn(() => "anon-key"),
  getInsforgeRemoteUrlMock: vi.fn(() => "https://example.insforge.app"),
}));

vi.mock("../insforge-config", () => ({
  getInsforgeAnonKey: getInsforgeAnonKeyMock,
  getInsforgeRemoteUrl: getInsforgeRemoteUrlMock,
}));

import { setPublicVisibility } from "../api";

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url").replace(/=/g, "");
const TOKEN = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: "writer-1" })}.sig`;

function postedBody() {
  const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ updated_at: "2026-12-19T00:00:00.000Z" }) }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

// This fork: what the user wears of their badges goes through the same switch.
describe("saving a title and a showcase (this fork)", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the title's id and the showcase as it is, and nothing of the rest", async () => {
    const fetchMock = postedBody();
    await setPublicVisibility({ accessToken: TOKEN, badge_title: "streak", showcase: ["multitool", "streak"] });
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({ badge_title: "streak", showcase: ["multitool", "streak"] });
  });

  it("sends null to take the title off, and an empty list to show none first", async () => {
    const fetchMock = postedBody();
    await setPublicVisibility({ accessToken: TOKEN, badge_title: null, showcase: [] });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ badge_title: null, showcase: [] });
  });

  it("leaves both out when neither was asked for, and sends them beside the rest when they are", async () => {
    const fetchMock = postedBody();
    await setPublicVisibility({ accessToken: TOKEN, enabled: false });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ enabled: false });
    await setPublicVisibility({ accessToken: TOKEN, anonymous: true, badge_title: "streak", showcase: ["multitool"] });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ anonymous: true, badge_title: "streak", showcase: ["multitool"] });
  });

  it("sends no showcase for one that is not a list, so that a slip on the way empties none", async () => {
    const fetchMock = postedBody();
    await setPublicVisibility({ accessToken: TOKEN, badge_title: "streak", showcase: "multitool" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ badge_title: "streak" });
  });
});
