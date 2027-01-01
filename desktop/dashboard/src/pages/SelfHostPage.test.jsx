import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { copy, setCopyLocale } from "../lib/copy";
import { SelfHostPage } from "./SelfHostPage.jsx";

beforeEach(() => setCopyLocale("en"));
afterEach(cleanup);

vi.mock("../hooks/useTheme.js", () => ({ useTheme: () => ({resolvedTheme:"light",setTheme:vi.fn()}) }));

it("documents the standalone package and switches between install and upgrade", async () => {
  render(<MemoryRouter><SelfHostPage /></MemoryRouter>);
  expect(screen.getByRole("heading", { name: "Run your own Token Tracker" })).toBeInTheDocument();
  expect(screen.getByText(/Node.js 20.11/)).toBeInTheDocument();
  expect(screen.getByText("sha256sum -c SHA256SUMS")).toBeInTheDocument();
  expect(screen.getByText(/install.sql/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Server source" })).toHaveAttribute("href", "https://github.com/LceAn/TokenTracker/tree/main/server");
  expect(screen.queryByRole("link", { name: /Cloud plans/ })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Existing instance" }));
  expect(screen.getByText(/theme upgrade/)).toBeInTheDocument();
  expect(screen.queryByText(/install.sql/)).toBeNull();
});

it("opens the deployment guide at the top after following a link below the pricing fold",async()=>{
  render(<div data-testid="page-scroller"><MemoryRouter initialEntries={["/cloud"]}><Routes>
    <Route path="/cloud" element={<Link to="/self-host">{copy("cloud.self_host.cta")}</Link>} />
    <Route path="/self-host" element={<SelfHostPage />} />
  </Routes></MemoryRouter></div>);
  const scroller=screen.getByTestId("page-scroller");
  scroller.scrollTop=795;
  await act(async () => { await userEvent.click(screen.getByRole("link",{name:"Read deployment guidance"})); });
  expect(await screen.findByRole("heading",{name:"Run your own Token Tracker"})).toBeInTheDocument();
  expect(scroller.scrollTop).toBe(0);
});
