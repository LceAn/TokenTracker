import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import WebDesk from "./WebDesk.jsx";
import { pinDesk, readDesk } from "./web-desk";
import { copy } from "../../lib/copy";
import { ACCENT_PRESETS } from "../../lib/theme/tokens";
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
it("adds a menu to an already running widget and only removes selected tools", () => {
  const menubar = { items:["date","clock"], icon:"cat", shortcuts:["community","themes"] };
  const accent = ACCENT_PRESETS[1];
  vi.setSystemTime(new Date(2027,1,3,18,29,51));
  render(<WebDesk />);
  act(() => pinDesk({ widget, dashboard:{ theme:{ colors:{ dark:{accent} } } } }, "dark"));
  click("start");
  act(() => vi.advanceTimersByTime(5000));
  act(() => pinDesk({ menubar }));
  expect(readDesk().widget.accent).toBe(accent);
  expect(screen.getByText("04:55")).toBeVisible();
  const trigger = document.querySelector(".tt-pinned-bar button");
  expect(trigger).toHaveTextContent("02/03");
  expect(trigger).toHaveTextContent("18:29");
  fireEvent.click(trigger);
  expect(trigger).toHaveAttribute("aria-expanded","true");
  expect(screen.getAllByRole("link").map(el => el.getAttribute("href"))).toEqual(["/community","/themes"]);
  fireEvent.keyDown(document,{ key:"Escape" });
  expect(trigger).toHaveFocus();
  expect(screen.queryByRole("link")).toBeNull();
  act(() => vi.advanceTimersByTime(5000));
  expect(trigger).toHaveTextContent("18:30");
  click("manage");
  fireEvent.click(screen.getByRole("button",{name:copy("studio.detach",{part:copy("studio.menubar")})}));
  expect(readDesk().menubar).toBeUndefined();
  expect(screen.getByText("04:50")).toBeVisible();
  act(() => pinDesk({menubar:{...menubar,shortcuts:["bad"]}}));
  expect(readDesk().widget).toBeDefined();
});

it("labels simulated usage, renders the current week and ticks a pinned seconds clock", () => {
  vi.setSystemTime(new Date(2027,0,8,11,12,13));
  pinDesk({ widget:{...widget,kind:"calendar",layout:"square"}, menubar:{ items:["todayTokens","none"] } });
  render(<WebDesk />);
  expect(screen.getByText(copy("studio.sample"))).toBeVisible();
  expect(document.querySelectorAll(".tt-week span")).toHaveLength(7);
  expect(document.querySelectorAll(".tt-week span")[4]).toHaveAttribute("aria-current","date");
  act(() => pinDesk({widget:{...widget,kind:"clock",seconds:true}}));
  expect(screen.getByText("11:12:13")).toBeVisible();
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText("11:12:14")).toBeVisible();
  expect(readDesk().menubar.items).toEqual(["todayTokens","none"]);
});
