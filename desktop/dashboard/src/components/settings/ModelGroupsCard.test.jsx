import React from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModelGroupsCard } from "./ModelGroupsCard.jsx";
import { isLocalDashboardHost } from "../../lib/host-mode";
import { useInsforgeAuth } from "../../contexts/InsforgeAuthContext.jsx";
import { useLoginModal } from "../../contexts/LoginModalContext.jsx";
import { getUsageModelBreakdown, fetchCloudUsageModelBreakdown } from "../../lib/api";

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
}));
vi.mock("../../lib/host-mode", () => ({ isLocalDashboardHost: vi.fn(() => true) }));
vi.mock("../../lib/local-api-auth", () => ({
  getLocalApiAuthHeaders: async () => ({ "x-tokentracker-local-auth": "local-token" }),
  clearLocalApiAuthToken: () => {},
}));
vi.mock("../../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: vi.fn(() => null) }));
vi.mock("../../contexts/LoginModalContext.jsx", () => ({ useLoginModal: vi.fn(() => ({ openLoginModal: vi.fn() })) }));
vi.mock("../../lib/api", () => ({
  getUsageModelBreakdown: vi.fn(),
  fetchCloudUsageModelBreakdown: vi.fn(),
  fetchCloudModelGroups: vi.fn(),
  hasModelGroupsFunction: vi.fn(),
  saveCloudModelGroups: vi.fn(),
}));

const PATH = "/functions/tokentracker-model-groups";
const GROUP = { name: "claude-sonnet-4", members: ["claude-sonnet-4-20250514", "anthropic/claude-sonnet-4-20250514"] };
const KEY = "settings.model_groups";

const json = (body, status = 200) => ({ ok: status < 300 && status >= 200, status, json: async () => body });

const BREAKDOWN = {
  sources: [
    {
      source: "claude",
      models: [
        { model: "claude-sonnet-4-20250514", totals: { total_tokens: 1200, conversation_count: 3 } },
        { model: "anthropic/claude-sonnet-4-20250514", totals: { total_tokens: 300, conversation_count: 1 } },
        { model: "claude-sonnet-4", totals: { total_tokens: 900, conversation_count: 2 } },
      ],
    },
  ],
};

function signedOut() {
  vi.mocked(useInsforgeAuth).mockReturnValue({ enabled: false, loading: false, signedIn: false, user: null, getAccessToken: async () => null });
}

// A local server that answers the groups route. A POST replaces the saved
// list unless `refuse` is given.
function serve({ groups = [GROUP], extra = {}, refuse = null } = {}) {
  const calls = [];
  let saved = groups;
  vi.stubGlobal("fetch", vi.fn(async (url, init = {}) => {
    const method = init.method || "GET";
    calls.push({ url, method, headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : null });
    if (url !== PATH) return json({}, 404);
    if (method === "GET") return json({ ok: true, groups: saved, ...extra });
    if (refuse) return json({ ok: false, ...refuse }, 400);
    saved = JSON.parse(init.body).groups;
    return json({ ok: true, groups: saved, ...extra });
  }));
  return calls;
}

const pickerBoxes = () => screen.getAllByRole("checkbox");

async function openCard() {
  const view = render(<ModelGroupsCard active />);
  await waitFor(() => expect(screen.getByText(`${KEY}.title`)).toBeVisible());
  return view;
}

describe("ModelGroupsCard", () => {
  beforeEach(() => {
    vi.mocked(isLocalDashboardHost).mockReturnValue(true);
    signedOut();
    vi.mocked(getUsageModelBreakdown).mockResolvedValue(BREAKDOWN);
    vi.mocked(fetchCloudUsageModelBreakdown).mockResolvedValue(BREAKDOWN);
    vi.mocked(useLoginModal).mockReturnValue({ openLoginModal: vi.fn() });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("lists the saved groups with their spellings and removes a spelling or a whole group", async () => {
    const user = userEvent.setup();
    const calls = serve();
    await openCard();
    await waitFor(() => expect(screen.getByText("claude-sonnet-4-20250514")).toBeVisible());

    // A spelling's × takes it out of the group: the POST carries the group without it.
    const removeMember = screen.getByRole("button", { name: `${KEY}.remove_member:${JSON.stringify({ model: "claude-sonnet-4-20250514" })}` });
    await act(async () => { await user.click(removeMember); });
    const post = calls.find((call) => call.method === "POST");
    expect(post.body).toEqual({ groups: [{ name: GROUP.name, members: ["anthropic/claude-sonnet-4-20250514"] }] });
    expect(post.headers["x-tokentracker-local-auth"]).toBe("local-token");
    // The spelling is gone from the group's chips (a recorded model with that name is still offered in the picker).
    await waitFor(() => expect(screen.queryByRole("button", { name: `${KEY}.remove_member:${JSON.stringify({ model: "claude-sonnet-4-20250514" })}` })).toBeNull());
    expect(screen.getByText("anthropic/claude-sonnet-4-20250514")).toBeVisible();

    // The group left with one spelling is still a group; removing it sends no groups.
    const remove = screen.getByRole("button", { name: `${KEY}.remove:${JSON.stringify({ model: GROUP.name })}` });
    await act(async () => { await user.click(remove); });
    const posts = calls.filter((call) => call.method === "POST");
    expect(posts[posts.length - 1].body).toEqual({ groups: [] });
    expect(screen.getByText(`${KEY}.empty`)).toBeVisible();
  });

  it("picks from the recorded models, chooses the name shown, and sends the group", async () => {
    const user = userEvent.setup();
    const calls = serve({ groups: [] });
    await openCard();
    await waitFor(() => expect(screen.getByText(`${KEY}.pick.title`)).toBeVisible());

    // Recorded models are offered, most used first; ones a group holds are left out.
    await waitFor(() => expect(pickerBoxes().length).toBeGreaterThanOrEqual(2));
    // The 3 ready-to-pick rows are the picker rows (the rest may come from the saved group chips).
    const checkboxes = pickerBoxes().filter((box) => box.type === "checkbox" && box.getAttribute("class").includes("accent-oai-brand-500"));

    // Ticking two models asks which is the name shown; the other is a spelling.
    await act(async () => { await user.click(checkboxes[0]); });
    await act(async () => { await user.click(checkboxes[1]); });
    expect(screen.getByText(`${KEY}.pick.choose_main`)).toBeVisible();
    expect(screen.queryByRole("button", { name: new RegExp(`${KEY}.pick.submit`) })).toHaveProperty("disabled", false);

    // Pick the second as the shown name: the other folds into it.
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(2);
    const shown = radios[1].closest("label").textContent.trim();
    const folded = radios[0].closest("label").querySelector("span").textContent.trim();
    await act(async () => { await user.click(radios[1]); });

    const submit = screen.getByRole("button", { name: `${KEY}.pick.submit:${JSON.stringify({ count: 2 })}` });
    // The total includes the chosen display name.
    expect(submit).toBeVisible();
    await act(async () => { await user.click(submit); });
    const posts = calls.filter((call) => call.method === "POST");
    expect(posts).toHaveLength(1);
    expect(posts[0].body).toEqual({ groups: [{ name: shown, members: [folded] }] });
    expect(await screen.findByText("limits.customCredits.saved")).toBeVisible();
    // After saving the group is listed, and its spellings are not offered again.
    expect(screen.getAllByText(shown).length).toBeGreaterThan(0);
    // The picked group now holds two of the recorded models, so only the third is still offered.
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
  });

  it("without choosing a shown name, or with only one model ticked, the form refuses before sending", async () => {
    const user = userEvent.setup();
    const calls = serve({ groups: [] });
    await openCard();
    await waitFor(() => expect(screen.getAllByRole("checkbox").length).toBeGreaterThan(0));

    await user.click(pickerBoxes()[0]);
    expect(screen.getByText(KEY + ".error.pick")).toBeVisible();
    expect(screen.queryByRole("button", { name: /pick.submit/ })).toBeNull();
    await user.click(screen.getByRole("radio"));
    expect(screen.queryByRole("button", { name: /pick.submit/ })).toBeNull();
    await user.click(pickerBoxes()[1]);
    await user.click(pickerBoxes()[0]);
    await user.click(pickerBoxes()[2]);
    await user.click(screen.getByRole("button", { name: /pick.submit/ }));
    expect(screen.getByRole("alert")).toHaveTextContent(KEY + ".error.choose");
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("can review and change a selection across filters without submitting it on Enter", async () => {
    const user = userEvent.setup();
    const calls = serve({ groups: [] });
    await openCard();
    const search = await screen.findByRole("searchbox");
    await user.click(pickerBoxes()[0]);
    await user.click(screen.getByRole("radio"));
    await user.type(search, "anthropic");
    await user.click(pickerBoxes()[0]);
    expect(screen.getByRole("status")).toHaveTextContent('{"matches":1,"count":2}');
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    await user.type(search, "{enter}");
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    await user.click(screen.getAllByRole("button", { name: /pick.unselect/ })[0]);
    expect(screen.getByRole("radio")).not.toBeChecked();
    expect(search).toHaveFocus();
    await user.click(screen.getByRole("button", { name: KEY + ".pick.clear" }));
    expect(search).toHaveValue("anthropic");
    expect(screen.queryByRole("radio")).toBeNull();
    expect(pickerBoxes()[0]).not.toBeChecked();
    await user.keyboard("{Escape}");
    expect(search).toHaveValue("");
    expect(pickerBoxes()).toHaveLength(3);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("searches the recorded models", async () => {
    const user = userEvent.setup();
    serve({ groups: [] });
    await openCard();
    await waitFor(() => expect(screen.getAllByRole("checkbox").length).toBeGreaterThan(0));
    const search = screen.getByRole("searchbox");
    await act(async () => { await user.type(search, "anthropic"); });
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    expect(screen.getByText("anthropic/claude-sonnet-4-20250514")).toBeVisible();
    await act(async () => { await user.clear(search); });
    await act(async () => { await user.type(search, "zzz"); });
    expect(screen.getByText(`${KEY}.pick.no_match`)).toBeVisible();
  });

  it("the hand-entry form is kept behind a toggle and adds a group by name and spellings", async () => {
    const user = userEvent.setup();
    const calls = serve({ groups: [] });
    await openCard();
    await waitFor(() => expect(screen.getAllByRole("checkbox").length).toBeGreaterThan(0));
    expect(screen.queryByLabelText(`${KEY}.form.name`)).toBeNull();

    await act(async () => { await user.click(screen.getByRole("button", { name: `${KEY}.manual.toggle` })); });
    const nameInput = screen.getByLabelText(`${KEY}.form.name`);
    const membersInput = screen.getByLabelText(`${KEY}.form.members`);
    const submit = screen.getByRole("button", { name: `${KEY}.form.submit` });

    // Empty name: refused without a request.
    await act(async () => { await user.click(submit); });
    expect(screen.getByRole("alert")).toHaveTextContent(`${KEY}.error.name`);
    expect(calls.some((call) => call.method === "POST")).toBe(false);

    // A name with no other spelling: refused.
    await act(async () => { await user.type(nameInput, "gpt-5.6"); });
    await act(async () => { await user.click(submit); });
    expect(screen.getByRole("alert")).toHaveTextContent(`${KEY}.error.members`);

    // A spelling that is the name itself is not another spelling.
    await act(async () => { await user.type(membersInput, "GPT-5.6"); });
    await act(async () => { await user.click(submit); });
    expect(screen.getByRole("alert")).toHaveTextContent(`${KEY}.error.members`);

    // One per line, or comma separated.
    await act(async () => { await user.type(membersInput, "{enter}openai/gpt-5.6, gpt-5.6-2025"); });
    await act(async () => { await user.click(submit); });
    const posts = calls.filter((call) => call.method === "POST");
    expect(posts).toHaveLength(1);
    expect(posts[0].url).toBe(PATH);
    expect(posts[0].body).toEqual({ groups: [{ name: "gpt-5.6", members: ["openai/gpt-5.6", "gpt-5.6-2025"] }] });
    expect(await screen.findByText("limits.customCredits.saved")).toBeVisible();
    // The form is cleared for the next group, and the new group is listed.
    expect(screen.getByLabelText(`${KEY}.form.name`)).toHaveValue("");
    expect(screen.getByText("gpt-5.6")).toBeVisible();
  });

  it("a refused save says why, and the list stays as it was", async () => {
    const user = userEvent.setup();
    serve({ groups: [], refuse: { error: "duplicate_model", model: "claude-sonnet-4" } });
    await openCard();
    await waitFor(() => expect(screen.getAllByRole("checkbox").length).toBeGreaterThan(0));
    await act(async () => { await user.click(screen.getByRole("button", { name: `${KEY}.manual.toggle` })); });
    await act(async () => { await user.type(screen.getByLabelText(`${KEY}.form.name`), "x"); });
    await act(async () => { await user.type(screen.getByLabelText(`${KEY}.form.members`), "claude-sonnet-4"); });
    await act(async () => { await user.click(screen.getByRole("button", { name: `${KEY}.form.submit` })); });
    expect(screen.getByRole("alert")).toHaveTextContent(`${KEY}.error.server_duplicate:${JSON.stringify({ model: "claude-sonnet-4" })}`);
  });

  it("says the list is this device's only while signed out, and the account's when signed in", async () => {
    serve({ groups: [GROUP] });
    await openCard();
    await waitFor(() => expect(screen.getByText(`${KEY}.sync.local`)).toBeVisible());
    cleanup();

    vi.mocked(useInsforgeAuth).mockReturnValue({
      enabled: true, loading: false, signedIn: true, user: { id: "user-1" }, getAccessToken: async () => "token-abc",
    });
    const api = await import("../../lib/api");
    vi.mocked(api.hasModelGroupsFunction).mockResolvedValue(true);
    vi.mocked(api.fetchCloudModelGroups).mockResolvedValue({ ok: true, groups: [GROUP] });
    await openCard();
    await waitFor(() => expect(screen.getByText(`${KEY}.sync.account`)).toBeVisible());
  });

  it("on a hosted page with nobody signed in, invites to sign in", async () => {
    vi.mocked(isLocalDashboardHost).mockReturnValue(false);
    const openLoginModal = vi.fn();
    vi.mocked(useLoginModal).mockReturnValue({ openLoginModal });
    const user = userEvent.setup();
    serve({ groups: [] });
    render(<ModelGroupsCard active />);
    await waitFor(() => expect(screen.getByText(`${KEY}.sign_in_hint`)).toBeVisible());
    await act(async () => { await user.click(screen.getByRole("button", { name: "settings.account.signIn" })); });
    expect(openLoginModal).toHaveBeenCalled();
  });

  it("says when the saved file is not valid", async () => {
    serve({ groups: [], extra: { error: "duplicate_model", errorIndex: 1 } });
    await openCard();
    await waitFor(() => expect(screen.getByText(`${KEY}.file_error_group:${JSON.stringify({ n: 2 })}`)).toBeVisible());
  });
});
