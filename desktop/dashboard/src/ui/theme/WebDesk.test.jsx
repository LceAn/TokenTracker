import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import WebDesk from "./WebDesk.jsx";
import { pinDesk, readDesk } from "./web-desk";
import { copy } from "../../lib/copy";
import sprite from "../../content/themes/sprout-pixel.json";

const widget = { kind:"focus", minutes:5, face:"ring", caption:"Notes", bar:"round", accent:"auto" };
const pet = { character:"bot", botColor:"auto", size:"small", sprite };
function click(id) { fireEvent.click(screen.getByRole("button",{name:copy(`studio.${id}`)})); }
beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });

it("pins only validated fields, counts down by elapsed time across collapse, pauses and unpins", () => {
  render(<WebDesk />);
  expect(screen.queryByRole("complementary")).toBeNull();
  act(() => pinDesk({ widget, pet, author:"Private", dashboard:{}, name:"Private" }));
  expect(readDesk()).toEqual({pet,widget});
  expect(document.querySelector(".tt-pixel-friend")).toHaveAttribute("data-motion","float");
  expect(screen.getByText("05:00")).toBeInTheDocument();
  click("start");
  click("collapse");
  act(()=>vi.advanceTimersByTime(65000));
  click("restore");
  expect(screen.getByText("03:55")).toBeVisible();
  click("pause");
  act(()=>vi.advanceTimersByTime(9000));
  expect(screen.getByText("03:55")).toBeVisible();
  click("flip");
  expect(screen.getByRole("complementary")).toHaveAttribute("data-side","left");
  click("start");
  act(()=>vi.advanceTimersByTime(235000));
  expect(screen.getByRole("status")).toHaveTextContent(copy("studio.complete"));
  click("restart");
  expect(screen.getByText("05:00")).toBeVisible();
  click("unpin");
  expect(readDesk()).toBeNull();
  expect(screen.queryByRole("complementary")).toBeNull();
});

it("ignores invalid saved data and explicitly labels quota samples", () => {
  pinDesk({ widget:{...widget, minutes:9999}, pet:{sprite} });
  expect(readDesk()).toBeNull();
  pinDesk({ widget:{...widget,kind:"quota"} });
  render(<WebDesk />);
  expect(screen.getByText(copy("studio.demo"))).toBeVisible();
});
