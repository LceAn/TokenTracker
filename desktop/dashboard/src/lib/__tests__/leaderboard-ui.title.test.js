import { describe, expect, it } from "vitest";
import { prependMeRowToPage } from "../leaderboard-ui";

// This fork: the row a page pins for the signed-in user carries the badge worn as a title.
describe("the signed-in user's pinned row", () => {
  const me = { rank: 23, user_id: "user-1", total_tokens: "789", badges: [{ id: "streak", tier: 2 }], badge_title: { id: "streak", tier: 2 } };

  it("carries the title as the board named it for them", () => {
    const [row] = prependMeRowToPage({ entries: [], me, meLabel: "Me" });
    expect(row).toMatchObject({ is_me: true, is_pinned: true, badge_title: { id: "streak", tier: 2 } });
  });

  it("says none where the board said none, or said nothing — as a board before the step does not", () => {
    expect(prependMeRowToPage({ entries: [], me: { ...me, badge_title: null }, meLabel: "Me" })[0].badge_title).toBeNull();
    const older = { ...me };
    delete older.badge_title;
    expect(prependMeRowToPage({ entries: [], me: older, meLabel: "Me" })[0].badge_title).toBeNull();
  });
});
