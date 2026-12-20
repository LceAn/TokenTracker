import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getUserBadges } from "../lib/api";
import { BUILT_IN_THEMES } from "../content/themes/built-ins.js";
import { parseThemeText } from "../lib/theme/schema";
import { useThemeUnlock } from "./use-theme-unlock.js";

// This fork: the badges that open themes, read where themes are offered.
// Nothing is asked of the server unless a theme named does ask; what is
// brought is what the server says the account holds.

const auth = vi.hoisted(() => ({ enabled: true, loading: false, user: { id: "user-1" }, getAccessToken: vi.fn(async () => "token") }));

vi.mock("../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: () => auth }));
vi.mock("../lib/api", () => ({ getUserBadges: vi.fn() }));
vi.mock("../lib/mock-data", () => ({ isMockEnabled: () => false }));

const built = (id) => parseThemeText(JSON.stringify(BUILT_IN_THEMES.find((theme) => theme.id === id))).theme;
const AMBER = [built("amber")];
const FREE = [built("sea-salt"), built("graphite")];
// Badges as the badges function sends them: an id and a tier each.
const held = (badges) => badges.map(([id, tier]) => ({ id, tier, metric_value: 1, thresholds: [], achieved: {} }));

// What the hook says of Amber, which asks, and of Sea Salt, which does not.
function Probe({ themes }) {
  const gate = useThemeUnlock(themes);
  const said = [gate.open(built("amber")), gate.open(built("sea-salt")), gate.settled, gate.signedIn].join(":");
  return <output data-testid="gate">{said}</output>;
}
function mount(themes) {
  return render(<Probe themes={themes} />);
}
const says = () => screen.getByTestId("gate").textContent;

beforeEach(() => {
  vi.mocked(getUserBadges).mockReset();
  auth.user = { id: "user-1" };
  auth.loading = false;
});

describe("useThemeUnlock (this fork)", () => {
  it("asks nothing of the server while none of the themes named asks for a badge", () => {
    mount(FREE);
    // Sea Salt is open; and what was never asked for is not known to be held, so Amber — asked of here or not — stays shut.
    expect(says()).toBe("false:true:true:true");
    mount([]);
    expect(getUserBadges).not.toHaveBeenCalled();
  });

  it("asks for the account's badges when one asks, and keeps the theme shut until they are brought", async () => {
    vi.mocked(getUserBadges).mockResolvedValue({ badges: held([["streak", 2]]) });
    mount(AMBER);
    expect(says()).toBe("false:true:false:true");
    await waitFor(() => expect(says()).toBe("true:true:true:true"), { timeout: 4000 });
    expect(getUserBadges).toHaveBeenCalledTimes(1);
  });

  it("keeps it shut while the badge is held below the tier", async () => {
    vi.mocked(getUserBadges).mockResolvedValue({ badges: held([["streak", 1]]) });
    mount(AMBER);
    await waitFor(() => expect(says()).toBe("false:true:true:true"));
  });

  it("keeps it shut for nobody signed in, and asks nothing", () => {
    auth.user = null;
    mount(AMBER);
    expect(says()).toBe("false:true:true:false");
    expect(getUserBadges).not.toHaveBeenCalled();
  });

  it("keeps it shut, and says so, when the badges could not be brought", async () => {
    vi.mocked(getUserBadges).mockRejectedValue(new Error("no answer"));
    mount(AMBER);
    await waitFor(() => expect(says()).toBe("false:true:true:true"));
  });

  it("follows the account", async () => {
    vi.mocked(getUserBadges).mockResolvedValue({ badges: held([["streak", 2]]) });
    const view = mount(AMBER);
    await waitFor(() => expect(says()).toBe("true:true:true:true"));
    vi.mocked(getUserBadges).mockResolvedValue({ badges: [] });
    await act(async () => {
      auth.user = { id: "user-2" };
      view.rerender(<Probe themes={AMBER} />);
    });
    await waitFor(() => expect(says()).toBe("false:true:true:true"));
    expect(getUserBadges).toHaveBeenLastCalledWith({ accessToken: "token", userId: "user-2" });
  });
});
