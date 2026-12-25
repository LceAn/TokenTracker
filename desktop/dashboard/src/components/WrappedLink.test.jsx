import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { copy, getCopyLocale, setCopyLocale } from "../lib/copy";
import { WrappedLink } from "./WrappedLink.jsx";

const originalLocale = getCopyLocale();
const review = "/wrapped?from=dashboard";
const medal = "/wrapped?year=2026&from=achievements&scene=6";

function Page({ to, onClick }) {
  const { pathname, search } = useLocation();
  return <>
    <WrappedLink to={to} onClick={onClick}>{copy("wrapped.open")}</WrappedLink>
    <output>{pathname + search}</output>
  </>;
}

function mount(to = review, onClick) {
  render(<MemoryRouter initialEntries={["/dashboard"]}><Page to={to} onClick={onClick} /></MemoryRouter>);
  return screen.getByRole("link");
}

const path = () => screen.getByRole("status").textContent;
const mac = (postMessage) => vi.stubGlobal("webkit", { messageHandlers: { nativeBridge: { postMessage } } });

beforeEach(() => {
  setCopyLocale("zh-TW");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.removeItem("tokentracker_native_app");
  setCopyLocale(originalLocale);
});

// This fork: the recap is this app's own page everywhere. No surface hands
// the year over to another site, and none asks the native shell to open one.
it.each(["hosted", "browser", "mac", "windows", "linux"])("opens the recap in the app's own router from a %s surface", (surface) => {
  const post = vi.fn();
  const invoke = vi.fn();
  const open = vi.spyOn(window, "open");
  if (surface === "mac") mac(post);
  if (surface === "windows") {
    vi.stubGlobal("chrome", { webview: { postMessage: post } });
    localStorage.setItem("tokentracker_native_app", "1");
  }
  if (surface === "linux") vi.stubGlobal("__TAURI_INTERNALS__", { invoke });
  const link = mount(medal);
  expect(link).toHaveAttribute("href", medal);
  expect(link).not.toHaveAttribute("target");
  fireEvent.click(link);
  expect(path()).toBe(medal);
  expect(post).not.toHaveBeenCalled();
  expect(invoke).not.toHaveBeenCalled();
  expect(open).not.toHaveBeenCalled();
});

it("keeps the options the page was given, and tells the one who asked", () => {
  const onReview = vi.fn();
  fireEvent.click(mount(medal + "&scope=local&lang=ja", onReview));
  expect(onReview).toHaveBeenCalledTimes(1);
  expect(path()).toBe(medal + "&scope=local&lang=ja");
});

it("stays put when the one who asked prevents it", () => {
  const onReview = vi.fn((event) => event.preventDefault());
  fireEvent.click(mount(review, onReview));
  expect(onReview).toHaveBeenCalledTimes(1);
  expect(path()).toBe("/dashboard");
});

it("wears the class and name it is given", () => {
  render(
    <MemoryRouter>
      <WrappedLink to={review} className="tt-wrapped-banner" draggable={false} aria-label={copy("wrapped.open")} />
    </MemoryRouter>,
  );
  const link = screen.getByRole("link", { name: copy("wrapped.open") });
  expect(link).toHaveClass("tt-wrapped-banner");
  expect(link).toHaveAttribute("draggable", "false");
  expect(link).toHaveAttribute("href", review);
});
