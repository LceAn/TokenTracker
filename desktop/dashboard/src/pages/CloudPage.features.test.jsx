import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copy, setCopyLocale } from "../lib/copy";
import { CloudPage } from "./CloudPage.jsx";

const state = vi.hoisted(() => ({ official: true, signedIn: true, openLoginModal: vi.fn() }));

vi.mock("../components/cloud/CloudElectricLogo.jsx", () => ({ CloudElectricLogo: () => null }));
vi.mock("../contexts/LoginModalContext.jsx", () => ({
  useLoginModal: () => ({ openLoginModal: state.openLoginModal }),
}));
vi.mock("../lib/insforge-config", () => ({ isOfficialInsforgeInstance: () => state.official }));
vi.mock("../hooks/use-cloud-billing.js", () => ({
  useCloudCatalog: () => ({
    catalog: {
      environment: "live",
      policy: { phase: "active", launch_at: "2000-01-01", hosting_mode: "hosted" },
      prices: [],
      providers: { waffo: false },
      limits: { machines: 99, sync_minutes: 15, hourly_history_days: 90, daily_history_months: 24, trial_days: 7 },
    },
    loading: false,
  }),
  useCloudAccount: () => ({
    account: null,
    loading: false,
    auth: { signedIn: state.signedIn, user: state.signedIn ? { id: "reader" } : null, getAccessToken: vi.fn() },
    refresh: vi.fn(),
  }),
}));

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

function Page() {
  return <MemoryRouter initialEntries={["/cloud"]}><CloudPage /><Location /></MemoryRouter>;
}

// The plans page is where a person new to the instance reads what the cloud
// is; the page of what this fork adds is one click from there — except on the
// original project's cloud, where there is nothing of this fork to point at.
describe("Cloud page, the link to what the fork adds", () => {
  beforeEach(() => {
    setCopyLocale("en");
    localStorage.clear();
    sessionStorage.clear();
    state.official = false;
    state.signedIn = false;
    state.openLoginModal.mockReset();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
  });
  afterEach(() => { cleanup(); });

  it("offers the page of what the community edition adds, and leads there", async () => {
    render(<Page />);
    const link = screen.getByRole("link", { name: copy("cloud.features.cta") });
    expect(link).toHaveAttribute("href", "/features");
    expect(link.closest("section")).toHaveTextContent(copy("cloud.features.title"));
    expect(link.closest("section")).toHaveTextContent(copy("cloud.features.body"));
    await act(async () => { await userEvent.click(link); });
    expect(screen.getByTestId("location")).toHaveTextContent("/features");
  });

  it("says nothing of the fork on the original project's cloud", () => {
    state.official = true;
    render(<Page />);
    expect(screen.queryByText(copy("cloud.features.title"))).toBeNull();
    expect(screen.queryByRole("link", { name: copy("cloud.features.cta") })).toBeNull();
    // The rest of the page is as it was.
    expect(screen.getByRole("link", { name: copy("cloud.self_host.cta") })).toBeInTheDocument();
  });
});
