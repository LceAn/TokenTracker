import React from "react";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { copy } from "../lib/copy";
import { boardColumns } from "../lib/leaderboard-board";
import { LEADERBOARD_TOKEN_COLUMNS } from "../lib/leaderboard-columns";
import { LeaderboardBoardColumnHeader } from "./LeaderboardBoardColumnHeader.jsx";

const columnOf = (key) => LEADERBOARD_TOKEN_COLUMNS.find((column) => column.key === key);

describe("LeaderboardBoardColumnHeader", () => {
  it("keeps the heading the ten fixed columns had", () => {
    const { container } = render(<LeaderboardBoardColumnHeader column={columnOf("hermes_tokens")} />);

    expect(container.querySelector('img[src="/brand-logos/hermes.svg"]')).toHaveClass("dark:invert");
    expect(container.textContent).toBe(copy("leaderboard.column.hermes"));
  });

  it("names a tool column by its tool, and draws it by the dashboard's own mark for it", () => {
    const [antigravity] = boardColumns([{ source: "antigravity", total_tokens: 300 }]);
    const { container } = render(<LeaderboardBoardColumnHeader column={antigravity} />);

    expect(container.textContent).toBe("Antigravity");
    expect(container.querySelector('img[src="/brand-logos/antigravity.svg"]')).toBeInTheDocument();
  });

  it("draws a tool whose mark is not a picture of its own, in a colour that shows on either theme", () => {
    // ZCode's and WorkBuddy's marks are drawn, as Claude's is.
    const [zcode] = boardColumns([{ source: "zcode", total_tokens: 300 }]);
    const { container, rerender } = render(<LeaderboardBoardColumnHeader column={zcode} />);
    const workbuddy = boardColumns([{ source: "workbuddy", total_tokens: 300 }])[0];

    expect(container.textContent).toBe("ZCode");
    expect(container.querySelector("svg")).toHaveClass("dark:text-oai-gray-200");
    rerender(<LeaderboardBoardColumnHeader column={workbuddy} />);

    expect(container.textContent).toBe("WorkBuddy");
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("is the other column, without a mark, as it was", () => {
    const columns = boardColumns([{ source: "zcode", total_tokens: 300 }, { source: "other", total_tokens: 7 }]);
    const { container } = render(<LeaderboardBoardColumnHeader column={columns[columns.length - 1]} />);

    expect(container.textContent).toBe(copy("leaderboard.column.supplemental"));
    expect(container.querySelector("img, svg")).toBeNull();
  });
});
