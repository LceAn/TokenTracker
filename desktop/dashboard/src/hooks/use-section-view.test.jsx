import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { useSectionView } from "./use-section-view.js";

// The pages of one section, as a section declares them at its module level.
const VIEWS = ["first", "second", "third"];

// A button per way the hook can be asked for a page; `pick` null goes back.
const CHOICES = [
  { name: "second", pick: "second" },
  { name: "first", pick: "first" },
  { name: "elsewhere", pick: "elsewhere" },
  { name: "back", pick: null },
];

// Shows what the hook reads and writes.
function Section() {
  const { view, selectView } = useSectionView(VIEWS);
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="view">{view}</output>
      <output data-testid="address">{location.pathname + location.search}</output>
      {CHOICES.map(({ name, pick }) => (
        <button
          key={name}
          type="button"
          onClick={() => (pick ? selectView(pick) : navigate(-1))}
        >
          {name}
        </button>
      ))}
    </>
  );
}

function mount(entry, entries) {
  return render(
    <MemoryRouter initialEntries={entries || [entry]}>
      <Section />
    </MemoryRouter>,
  );
}

const view = () => screen.getByTestId("view").textContent;
const address = () => screen.getByTestId("address").textContent;
const choose = (name) => screen.getByRole("button", { name });

// The same hook for pages that live under another one: with no view in the
// address the parent shows its own page, so their default has to be named.
function PagesUnderAnother() {
  const { view, selectView } = useSectionView(VIEWS, { defaultView: "second", named: true });
  const location = useLocation();
  return (
    <>
      <output data-testid="view">{view}</output>
      <output data-testid="address">{location.pathname + location.search}</output>
      {CHOICES.filter(({ pick }) => pick).map(({ name, pick }) => (
        <button key={name} type="button" onClick={() => selectView(pick)}>{name}</button>
      ))}
    </>
  );
}

function mountNested(entry) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <PagesUnderAnother />
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe("useSectionView for pages under another one", () => {
  it("reads its default page when the address names none, without writing it", () => {
    mountNested("/settings?section=about");

    expect(view()).toBe("second");
    expect(address()).toBe("/settings?section=about");
  });

  it("names its default page in the address when it is chosen", async () => {
    mountNested("/settings?section=about&view=third");

    await act(async () => {
      await userEvent.setup().click(choose("second"));
    });

    expect(view()).toBe("second");
    expect(address()).toBe("/settings?section=about&view=second");
  });
});

describe("useSectionView", () => {
  it("shows the first page of a section when the address names none", () => {
    mount("/settings?section=about");

    expect(view()).toBe("first");
    expect(address()).toBe("/settings?section=about");
  });

  it("reads the page the address names", () => {
    mount("/settings?section=about&view=third");

    expect(view()).toBe("third");
  });

  it("reads a page it does not know as the first", () => {
    mount("/settings?section=about&view=elsewhere");

    expect(view()).toBe("first");
    expect(address()).toBe("/settings?section=about&view=elsewhere");
  });

  it("writes a chosen page into the address and keeps its other parameters", async () => {
    mount("/settings?section=about&source=guide");

    await act(async () => {
      await userEvent.setup().click(choose("second"));
    });

    expect(view()).toBe("second");
    expect(address()).toBe("/settings?section=about&source=guide&view=second");
  });

  it("leaves the first page out of the address", async () => {
    mount("/settings?section=about&view=third");

    await act(async () => {
      await userEvent.setup().click(choose("first"));
    });

    expect(view()).toBe("first");
    expect(address()).toBe("/settings?section=about");
  });

  it("goes back to the first page when asked for one it does not have", async () => {
    mount("/settings?section=about&view=third");

    await act(async () => {
      await userEvent.setup().click(choose("elsewhere"));
    });

    expect(view()).toBe("first");
    expect(address()).toBe("/settings?section=about");
  });

  it("follows the address when it changes, as on browser Back", async () => {
    mount("/settings?section=about", ["/settings?section=about", "/settings?section=about&view=third"]);
    expect(view()).toBe("third");

    await act(async () => {
      await userEvent.setup().click(choose("back"));
    });

    expect(view()).toBe("first");
    expect(address()).toBe("/settings?section=about");
  });
});
