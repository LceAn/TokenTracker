import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ReleaseNotes } from "./ReleaseNotes.jsx";

const NOTES = [
  "## What is new",
  "",
  "The **update dialog** and a [guide](https://github.com/LceAn/TokenTracker/blob/main/server/README.en.md).",
  "",
  "- first",
  "- second `tokentracker sync`",
  "",
  "| File | Use |",
  "| --- | ---: |",
  "| `setup.exe` | Windows |",
  "",
  "```bash",
  "tokentracker sync",
  "```",
  "",
  "> quoted",
  "",
  "---",
  "",
  "1. one",
].join("\n");

// A body with markup in it. The tags are put together here rather than written
// out, so this file does not itself contain them.
const tag = (name, rest = "") => `<${name}${rest}>`;
const IMG = tag("img", ' src=x onerror="alert(1)"');
const SCRIPT = tag("script");
const SCRIPT_END = tag("/script");
const MARKUP_BODY = [IMG, `${SCRIPT}alert(2)${SCRIPT_END}`, "[go](javascript:alert(3))"].join("\n\n");

afterEach(cleanup);

describe("ReleaseNotes", () => {
  it("renders the notes as the elements they were written as", () => {
    const { container } = render(<ReleaseNotes markdown={NOTES} />);

    // A release's own "##" drops one level, under the dialog's title.
    const heading = screen.getByRole("heading", { level: 3, name: "What is new" });
    expect(heading.tagName).toBe("H3");
    expect(container.querySelector("strong")).toHaveTextContent("update dialog");
    expect(screen.getByRole("link", { name: "guide" })).toHaveAttribute("href", "https://github.com/LceAn/TokenTracker/blob/main/server/README.en.md");
    expect(screen.getAllByRole("list")).toHaveLength(2);
    expect(container.querySelectorAll("li")).toHaveLength(3);
    expect(container.querySelector("code")).toHaveTextContent("tokentracker sync");

    const table = screen.getByRole("table");
    expect(table.querySelector("th")).toHaveTextContent("File");
    const cells = table.querySelectorAll("tbody td");
    expect(cells[0]).toHaveTextContent("setup.exe");
    expect(cells[0]).toHaveAttribute("class", expect.not.stringContaining("text-right"));
    expect(cells[1]).toHaveTextContent("Windows");
    expect(cells[1]).toHaveAttribute("class", expect.stringContaining("text-right"));

    expect(container.querySelector("pre code")).toHaveTextContent("tokentracker sync");
    expect(container.querySelector("blockquote")).toHaveTextContent("quoted");
    expect(container.querySelector("hr")).toBeInTheDocument();
    expect(container.querySelector("ol li")).toHaveTextContent("one");
  });

  it("shows nothing for a release without notes", () => {
    const { container } = render(<ReleaseNotes markdown="" />);
    expect(container.firstElementChild).toBeEmptyDOMElement();
  });

  it("shows nothing when there are no notes at all", () => {
    const { container } = render(<ReleaseNotes markdown={undefined} />);
    expect(container.firstElementChild).toBeEmptyDOMElement();
  });

  it("keeps markup in a body as the text it was written as", () => {
    const { container } = render(<ReleaseNotes markdown={MARKUP_BODY} />);

    for (const line of MARKUP_BODY.split("\n\n")) {
      expect(screen.getByText(line)).toBeInTheDocument();
    }
    expect(container.querySelector("img, script, iframe")).toBeNull();
    expect(container.querySelectorAll("a")).toHaveLength(0);
  });

  it("opens links away from the dashboard, in a page of their own", () => {
    render(<ReleaseNotes markdown={"[guide](https://example.com/a) and https://example.com/b."} />);
    for (const link of screen.getAllByRole("link")) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
    }
    expect(screen.getByRole("link", { name: "https://example.com/b" })).toHaveAttribute("href", "https://example.com/b");
  });
});
