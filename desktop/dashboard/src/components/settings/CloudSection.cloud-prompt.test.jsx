import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { copy, setCopyLocale } from "../../lib/copy";
import { publishCloudPromptBilling } from "../../lib/cloud-prompt-policy.js";
import { AccountSection } from "./AccountSection.jsx";
import { CloudSection } from "./CloudSection.jsx";
import { useAccountProfileSettings } from "./useAccountProfileSettings.js";

const values = vi.hoisted(() => ({ userId: "", cloudSyncOn: false, toggle: vi.fn() }));
vi.mock("./useAccountProfileSettings.js", async () => {
  const { useState } = await vi.importActual("react");
  return { useAccountProfileSettings: () => {
    const [cloudSyncOn, setCloudSyncOn] = useState(values.cloudSyncOn);
    return {
  enabled: true, signedIn: true, userId: values.userId, email: "", name: {}, github: {},
  showLocalCloudSync: true, cloudSyncOn, handleCloudSyncToggle: () => {
    values.toggle();
    setCloudSyncOn((current) => !current);
  },
  handleCloudSyncDisable: () => {
    values.toggle();
    setCloudSyncOn(false);
  },
  publicProfileOn: false, signOut: vi.fn(), handlePublicProfileToggle: vi.fn(),
    };
  } };
});
vi.mock("../cloud/CloudMembershipCard.jsx", () => ({ CloudMembershipCard: ({ syncControl }) => <div data-testid="cloud-membership">{syncControl}</div> }));
// The sync control is on the Cloud section's own pages, which read their page
// from the address; the leaderboard switch is on a page of the Account section.
function Section({ Cloud }) {
  const settings = useAccountProfileSettings();
  return Cloud ? <CloudSection settings={settings} /> : <AccountSection settings={settings} />;
}
function mount(path = "/settings?section=cloud&view=tools") {
  return render(<MemoryRouter initialEntries={[path]}><Section Cloud /></MemoryRouter>);
}
let count = 0;
beforeEach(() => {
  setCopyLocale("en");
  localStorage.clear();
  values.userId = `settings-prompt-${++count}`;
  values.cloudSyncOn = false;
  values.toggle.mockReset().mockImplementation(() => { values.cloudSyncOn = !values.cloudSyncOn; });
  publishCloudPromptBilling("catalog", { environment: "live", checkout_verified: true,
    policy: { phase: "active", launch_at: "2020-01-01" }, providers: { waffo: true } }, null);
  publishCloudPromptBilling("account", { membership: { status: "free", environment: "live", phase: "active",
    trial_available: true, can_read_cloud: false, can_upload_cloud: false }, machine_count: 2 }, values.userId);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("waits for the user's sync action and keeps the existing free-sync operation available", async () => {
  mount();
  // The sync control is on the Cloud section's tools page; the leaderboard
  // switch is not on any of its pages.
  expect(screen.queryByRole("switch", { name: copy("settings.account.showOnLeaderboard") })).not.toBeInTheDocument();
  expect(screen.getByTestId("cloud-membership")).toBeInTheDocument();
  const switchControl = screen.getByRole("switch", { name: copy("settings.account.cloudSync") });
  expect(switchControl.closest(".tt-cloud-sync-control")).toHaveClass("tt-cloud-theme");
  expect(screen.queryByRole("region", { name: "Cloud options" })).not.toBeInTheDocument();
  await act(async () => { await userEvent.click(switchControl); });
  expect(values.toggle).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("link", { name: "Try Cloud free" })).toBeInTheDocument();
  expect(screen.getByText(/Free community uploads continue daily/)).toBeInTheDocument();
  await act(async () => { await userEvent.click(screen.getByRole("button", { name: "Use local data" })); });
  expect(values.toggle).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("region", { name: "Cloud options" })).not.toBeInTheDocument();
});

it("keeps the leaderboard switch on the Account section's public profile page, with no cloud control next to it", () => {
  render(<MemoryRouter initialEntries={["/settings?section=account&view=profile"]}><Section /></MemoryRouter>);
  const leaderboard = screen.getByRole("switch", { name: copy("settings.account.showOnLeaderboard") });
  expect(leaderboard.closest(".tt-cloud-sync-control")).toBeNull();
  expect(leaderboard).toHaveAttribute("aria-checked", "false");
  expect(screen.queryByRole("switch", { name: copy("settings.account.cloudSync") })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Try Cloud free" })).not.toBeInTheDocument();
  expect(screen.queryByTestId("cloud-membership")).not.toBeInTheDocument();
});

it("does not sell a trial after sync when the account only has one registered device", async () => {
  publishCloudPromptBilling("account", { membership: { status: "free", environment: "live", phase: "active",
    trial_available: true, can_read_cloud: false, can_upload_cloud: false }, machine_count: 1 }, values.userId);
  mount();
  await act(async () => { await userEvent.click(screen.getByRole("switch", { name: copy("settings.account.cloudSync") })); });
  expect(screen.getByRole("link", { name: "Learn about Cloud" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Try Cloud free" })).not.toBeInTheDocument();
});

it.each(["en", "zh-CN", "zh-TW", "ja", "ko", "de", "fr"])(
  "shows the quota disclosure for an existing Cloud opt-in in %s without re-enabling sync",
  // An account that turned sync on before: the control is on when the page
  // opens, and the quota disclosure is what it says, in every language.
  (locale) => {
    const english = copy("settings.account.cloudSyncHint");
    setCopyLocale(locale);
    values.cloudSyncOn = true;
    mount();
    const toggle = screen.getByRole("switch", { name: copy("settings.account.cloudSync") });
    const hint = copy("settings.account.cloudSyncHint");
    if (locale !== "en") expect(hint).not.toBe(english);
    expect(hint).toContain(copy("nav.limits"));
    expect(screen.getByText(hint)).toBeVisible();
    expect(toggle).toHaveAccessibleDescription(/24/);
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(values.toggle).not.toHaveBeenCalled();
  },
);
