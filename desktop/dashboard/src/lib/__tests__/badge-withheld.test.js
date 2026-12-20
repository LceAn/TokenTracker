import { describe, expect, it } from "vitest";
import { readWithheld, withheldOf } from "../badge-withheld.js";

describe("what an instance withholds while its board is too small (this fork)", () => {
  it("is nothing where the answer says nothing, or something else", () => {
    expect(readWithheld(undefined)).toEqual([]);
    expect(readWithheld(null)).toEqual([]);
    expect(readWithheld({ podium: 100 })).toEqual([]);
    expect(readWithheld("podium")).toEqual([]);
  });

  it("is what the answer names, each with how many the board has to hold", () => {
    expect(readWithheld([{ id: "podium", minimum_users: 100 }])).toEqual([{ id: "podium", minimum_users: 100 }]);
    // As a number comes back from the database: a string.
    expect(readWithheld([{ id: "podium", minimum_users: "100.0" }])).toEqual([{ id: "podium", minimum_users: 100 }]);
  });

  it("leaves out whatever is not such a badge, and keeps the rest", () => {
    expect(readWithheld([
      { id: "podium", minimum_users: 100 }, null, { id: "", minimum_users: 5 }, { id: "streak" },
      { id: "streak", minimum_users: 0 }, { minimum_users: 5 }, { id: "x", minimum_users: "many" }, "podium",
    ])).toEqual([{ id: "podium", minimum_users: 100 }]);
  });

  it("says of one badge what the board has to hold, or that it is not withheld", () => {
    expect(withheldOf([{ id: "podium", minimum_users: 100 }], "podium")).toBe(100);
    expect(withheldOf([{ id: "podium", minimum_users: 100 }], "streak")).toBeNull();
    expect(withheldOf(undefined, "podium")).toBeNull();
    expect(withheldOf([{ id: "podium", minimum_users: 100 }], undefined)).toBeNull();
  });
});
