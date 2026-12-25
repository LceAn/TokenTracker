import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { LocaleContext } from "../ui/foundation/LocaleProvider.jsx";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnnualAwards } from "../ui/achievements/AnnualAwards.jsx";
import { useWrappedReport, useWrappedSource } from "../hooks/use-wrapped-report";
import WrappedPage from "./WrappedPage";

const fixtures = vi.hoisted(() => ({
  auth: null,
  local: true,
  cloud: vi.fn(),
  render: vi.fn(),
  designs: [{
    id: "fire", title_en: "Flame", emblem: { path: "award" },
    titles: { en: "Flame", ja: "消えない火" },
    rules: { en: "30-day streak", ja: "30日以上連続" },
  }],
}));
vi.mock("../contexts/InsforgeAuthContext.jsx", () => ({
  useInsforgeAuth: () => fixtures.auth,
}));
vi.mock("../lib/api", () => ({
  getLocalAchievements: async () => ({
    achievements: [],
    annual_awards: [{ year: 2020, persona: { id: "device" } }],
    annual_catalog: [{ id: "device", title_en: "Device badge", emblem: { path: "device" } }],
  }),
  getUserBadges: async () => ({ badges: [] }),
}));
vi.mock("../lib/mock-data", () => ({ isMockEnabled: () => false }));
vi.mock("../ui/achievements/AchievementsSection.jsx", () => ({ AchievementsSection: () => null }));
vi.mock("../lib/host-mode", () => ({
  isLocalDashboardHost: () => fixtures.local,
  isProductionHost: () => false,
}));
vi.mock("../lib/insforge-config", () => ({
  getInsforgeInstanceFingerprint: () => "https://test.invalid",
  getInsforgeRemoteUrl: () => "https://test.invalid",
  isOfficialInsforgeInstance: () => false,
}));
vi.mock("../lib/mock-mode", () => ({ isMockEnabled: () => false }));
vi.mock("../lib/wrapped-cloud", () => ({ fetchWrappedCloud: fixtures.cloud }));
vi.mock("../lib/copy", () => ({
  copy: (key, params) => [key, params?.year].filter(Boolean).join(" "),
  getCopyLocale: () => "en",
}));
vi.mock("virtual:wrapped-runtime", () => ({
  aggregateAccountWrapped: (report) => ({
    year: report.year, scope: "account", totals: { tokens: report.tokens },
    persona: { id: "fire", reasons: { en: "30 days", ja: "30日間" } },
  }),
  annualCatalog: fixtures.designs,
  renderWrappedHtml: fixtures.render,
}));

const year = new Date().getFullYear();
const signedIn = (id) => ({ enabled: true, signedIn: true, user: { id }, getAccessToken: async () => "private" });
const renderTree = (child, query = "", lang = "en") => (
  <LocaleContext.Provider value={{ resolvedLocale: lang }}>
    <MemoryRouter initialEntries={["/wrapped"+query]}>{child}</MemoryRouter>
  </LocaleContext.Provider>
);
function wrappedPage(locale = "en", search = "") {
  return renderTree(<WrappedPage />, search, locale);
}
const fixture = (year) => ({ year, tokens: 120, community: { rank: 7 } });
const film = () => document.querySelector("iframe");
const local = vi.fn();
function Awards() {
  const source = useWrappedSource();
  const record = useWrappedReport(source, { mode: "collection", enabled: source.scope === "account" });
  return <div>{record.annualAwards?.map((item) => item.year).join(",") || record.status}</div>;
}

beforeEach(() => {
  fixtures.local = true;
  fixtures.auth = signedIn("private-account");
  fixtures.cloud.mockImplementation(async ({ year }) => fixture(year));
  fixtures.render.mockImplementation(async (report) => JSON.stringify(report));
  local.mockImplementation(async () => Response.json({year, totals:{tokens:500}, tz_offset_minutes:480}));
  vi.stubGlobal("fetch", local);
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("account-wide annual report", () => {
  it("resumes a desktop account handoff at login instead of reading a signed-out browser's local queue", async () => {
    fixtures.auth = { enabled: true, signedIn: false };
    function LoginTarget() {
      return <output>{new URLSearchParams(useLocation().search).get("next")}</output>;
    }
    const search = "?scope=account&year=2025&scene=6&lang=ko";
    render(renderTree(<Routes>
      <Route path="/wrapped" element={<WrappedPage />} />
      <Route path="/login" element={<LoginTarget />} />
    </Routes>, search));
    expect(await screen.findByText("/wrapped" + search)).toBeInTheDocument();
    expect(local).not.toHaveBeenCalled();
    expect(fixtures.cloud).not.toHaveBeenCalled();
  });

  it("opens the requested local edition and native language even if the browser is signed in", async () => {
    render(wrappedPage("en", "?scope=local&lang=zh-TW&scene=6"));
    await waitFor(() => expect(film()).toBeTruthy());
    expect(film().getAttribute("src")).toMatch(/lang=zh-TW#scene=6$/);
    expect(fixtures.cloud).not.toHaveBeenCalled();
  });

  it("on localhost ignores device filters and uses a self-contained cloud film with the award deep link", async () => {
    render(wrappedPage("en", "?from=achievements&scene=6&year=2025&device=here&profile=private"));
    await waitFor(() => expect(film()).toBeTruthy());
    expect(fixtures.cloud).toHaveBeenCalledWith({
      auth: { userId: "private-account", getAccessToken: fixtures.auth.getAccessToken },
      year: 2025, tzOffsetMinutes: -new Date().getTimezoneOffset(), includeCommunity: true,
    });
    expect(fixtures.render).toHaveBeenCalledWith(expect.objectContaining({ year: 2025, community: { rank: 7 } }),
      { startAtAward: true, lang: "en", handle: "" });
    expect(film().getAttribute("srcdoc")).not.toContain("private");
    expect(film()).not.toHaveAttribute("src");
    expect(local).not.toHaveBeenCalled();
  });

  it("passes each dashboard locale to account and local films when the preference changes", async () => {
    const locales = ["zh-CN", "zh-TW", "ja", "ko", "de", "fr", "en"];
    const view = render(wrappedPage(locales[0]));
    for (const lang of locales) {
      view.rerender(wrappedPage(lang));
      await waitFor(() => expect(fixtures.render).toHaveBeenLastCalledWith(
        expect.anything(), expect.objectContaining({ lang }),
      ));
    }
    expect(local).not.toHaveBeenCalled();

    fixtures.auth = { enabled: true, signedIn: false };
    for (const lang of locales) {
      view.rerender(wrappedPage(lang));
      await waitFor(() => expect(film()?.getAttribute("src")).toContain("lang=" + lang));
    }
  });

  it("does not render a prior owner's result or local report while auth is changing", async () => {
    let finish;
    fixtures.auth = { loading: true };
    const view = render(wrappedPage());
    expect(local).not.toHaveBeenCalled();
    expect(fixtures.cloud).not.toHaveBeenCalled();
    fixtures.auth = signedIn("first");
    view.rerender(wrappedPage());
    await waitFor(() => expect(film()).toBeTruthy());
    fixtures.cloud.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    fixtures.auth = signedIn("second");
    view.rerender(wrappedPage());
    expect(film()).toBeNull();
    await waitFor(() => expect(finish).toBeTypeOf("function"));
    fixtures.auth = signedIn("third");
    view.rerender(wrappedPage());
    await waitFor(() => expect(film()).toBeTruthy());
    finish(fixture(2005));
    await new Promise(resolve => setTimeout(resolve,0));
    expect(film().getAttribute("srcdoc")).not.toContain("2005");
    expect(fixtures.render).toHaveBeenCalledTimes(2);
    expect(local).not.toHaveBeenCalled();
  });

  it("only loads local usage after explicit selection when an account is denied", async () => {
    fixtures.cloud.mockRejectedValue({ status: 402, code: "cloud_read_only_expired" });
    render(wrappedPage());
    await screen.findByText("wrapped.account_error");
    expect(screen.getByText("cloud.membership.expired_detail")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "cloud.action.view_plans" })).toHaveAttribute("href", "/cloud");
    expect(local).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("wrapped.local_action"));
    await waitFor(() => expect(film()).toBeTruthy());
    expect(film().getAttribute("src")).toMatch(/^\/functions\/tokentracker-wrapped-html\?/);
    expect(film()).not.toHaveAttribute("srcdoc");
  });

  it("redirects signed-out hosted visitors to login with a clean wrapped return path", async () => {
    fixtures.local = false;
    fixtures.auth = { enabled: true, signedIn: false };
    function LoginTarget() {
      return <output>{new URLSearchParams(useLocation().search).get("next")}</output>;
    }
    render(renderTree(<Routes>
      <Route path="/wrapped" element={<WrappedPage />} />
      <Route path="/login" element={<LoginTarget />} />
    </Routes>, "?year=2026&from=achievements&scene=6&lang=zh-CN&extra=drop"));
    expect(await screen.findByText("/wrapped?year=2026&from=achievements&scene=6&lang=zh-CN")).toBeInTheDocument();
    expect(local).not.toHaveBeenCalled();
    expect(fixtures.cloud).not.toHaveBeenCalled();
  });

  it("keeps the local viewer for a signed-out user", async () => {
    fixtures.auth = { enabled: true, signedIn: false };
    render(wrappedPage());
    await waitFor(() => expect(film()).toBeTruthy());
    expect(fixtures.cloud).not.toHaveBeenCalled();
    expect(local).toHaveBeenCalledTimes(1);
  });

  it("never requests a local API on a hosted account error and offers sign-in on 401", async () => {
    fixtures.local = false;
    fixtures.cloud.mockRejectedValue({ status: 401 });
    render(wrappedPage("en", "?year=2026&from=dashboard"));
    await screen.findByText("wrapped.account_error");
    expect(screen.getByRole("link", { name: "cloud.action.sign_in_continue" }))
      .toHaveAttribute("href", "/login?reauth=1&next=%2Fwrapped%3Fyear%3D2026%26from%3Ddashboard");
    expect(screen.queryByText("wrapped.local_action")).toBeNull();
    expect(local).not.toHaveBeenCalled();
  });

  it("uses the previous cloud year only when this year has no usage", async () => {
    fixtures.cloud.mockResolvedValueOnce({ year, tokens:0 });
    render(wrappedPage());
    await waitFor(() => expect(film()).toBeTruthy());
    expect(fixtures.cloud.mock.calls.map(([args]) => args.year)).toEqual([year,year-1]);
    expect(JSON.parse(film().getAttribute("srcdoc")).year).toEqual(year-1);
    expect(local).not.toHaveBeenCalled();
  });

  it("loads the two annual awards without asking for leaderboard snapshots", async () => {
    render(<Awards />);
    await screen.findByText(year+","+String(year-1));
    expect(fixtures.cloud.mock.calls.map(([args]) => [args.year,args.includeCommunity]))
      .toEqual([[year,false],[year-1,false]]);
    expect(local).not.toHaveBeenCalled();
  });

  // This fork: the collection is read off its own section. The page it sits
  // on is this fork's, and has its own tests.
  const awards = [
    { year, id: `wrapped:${year}`, persona: { id: "fire", reasons: { en: "30 days", ja: "30日間" } }, tokens: 9, active_days: 30, conversations: 3 },
    { year: year - 1, id: `wrapped:${year - 1}`, persona: { id: "fire", reasons: { en: "12 days", ja: "12日間" } }, tokens: 4, active_days: 12, conversations: 1 },
  ];
  function treeOf({ scope = "account", earned = awards, lang = "en" } = {}) {
    return renderTree(
      <AnnualAwards scope={scope} awards={earned} catalog={fixtures.designs} />,
      "",
      lang,
    );
  }
  function mount(props) {
    return render(treeOf(props));
  }

  it("names the year's badge and why it was earned, in the viewer's language", async () => {
    const view = mount();
    expect(await screen.findByRole("heading", { name: "Flame" })).toBeInTheDocument();
    expect(screen.getByText("30 days")).toBeInTheDocument();
    view.rerender(treeOf({ lang: "ja" }));
    expect(screen.getByRole("heading", { name: "消えない火" })).toBeInTheDocument();
    expect(screen.getByText("30日間")).toBeInTheDocument();
  });

  it("says what a design asks for once the collection is opened, and in the viewer's language", async () => {
    const view = mount();
    await screen.findByRole("heading", { name: "Flame" });
    // Shut until asked for.
    const opener = screen.getByRole("button", { name: "wrapped.all_awards" });
    expect(opener).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(opener);
    expect(opener).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/30-day streak/)).toBeVisible();
    view.rerender(treeOf({ lang: "ja" }));
    expect(screen.getByText(/30日以上連続/)).toBeVisible();
  });

  it("offers the recap and the badge as the app's own pages, never another site's", async () => {
    mount();
    await screen.findByRole("heading", { name: "Flame" });
    const medal = `/wrapped?year=${year}&from=achievements&scene=6`;
    expect(screen.getByRole("link", { name: `wrapped.award_open ${year}` })).toHaveAttribute("href", medal);
    const views = screen.getAllByRole("link", { name: "wrapped.award_view" });
    expect(views.length).toBeGreaterThan(0);
    for (const link of views) expect(link).toHaveAttribute("href", medal);
    expect(screen.getByRole("link", { name: "wrapped.open" })).toHaveAttribute("href", `/wrapped?year=${year}&from=achievements`);
    for (const link of screen.getAllByRole("link")) {
      expect(link.getAttribute("href")).toMatch(/^\/wrapped\?/);
      expect(link).not.toHaveAttribute("target");
    }
  });

  it("names the edition by whose badges they are", async () => {
    const view = mount({ scope: "local" });
    await screen.findByRole("heading", { name: "Flame" });
    expect(screen.getByText(`wrapped.edition ${year}`)).toBeInTheDocument();
    view.rerender(treeOf({ scope: "account" }));
    expect(screen.getByText(`wrapped.account_edition ${year}`)).toBeInTheDocument();
  });

  it("lets another year be chosen when more than one was earned, and not when only one was", async () => {
    const view = mount();
    await screen.findByRole("heading", { name: "Flame" });
    const earlier = String(year - 1);
    expect(screen.getByRole("button", { name: earlier })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("button", { name: earlier }));
    expect(screen.getByRole("button", { name: earlier })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("12 days")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "wrapped.open" })).toHaveAttribute("href", `/wrapped?year=${earlier}&from=achievements`);
    view.rerender(treeOf({ earned: [awards[0]] }));
    await screen.findByRole("heading", { name: "Flame" });
    expect(screen.queryByRole("button", { name: earlier })).toBeNull();
  });

  it("shows nothing where no year was earned, or where the badge earned has no design", async () => {
    const none = mount({ earned: [] });
    expect(none.container.firstChild).toBeNull();
    cleanup();
    const unknown = mount({ earned: [{ year, persona: { id: "retired" } }] });
    expect(unknown.container.firstChild).toBeNull();
  });
});
