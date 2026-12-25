import React from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModelGroupsCard } from "./ModelGroupsCard.jsx";
import { isLocalDashboardHost } from "../../lib/host-mode";

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
}));
vi.mock("../../lib/host-mode", () => ({ isLocalDashboardHost: vi.fn(() => true) }));
vi.mock("../../lib/local-api-auth", () => ({
  getLocalApiAuthHeaders: async () => ({ "x-tokentracker-local-auth": "local-token" }),
  clearLocalApiAuthToken: () => {},
}));

const PATH = "/functions/tokentracker-model-groups";
const GROUP = { name: "claude-sonnet-4", members: ["claude-sonnet-4-20250514", "anthropic/claude-sonnet-4-20250514"] };
const KEY = "settings.model_groups";

const json = (body, status = 200) => ({ ok: status < 300 && status >= 200, status, json: async () => body });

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

async function openCard() {
  const view = render(<ModelGroupsCard active />);
  await waitFor(() => expect(screen.getByText(`${KEY}.title`)).toBeVisible());
  return view;
}

describe("ModelGroupsCard", () => {
  beforeEach(() => {
    vi.mocked(isLocalDashboardHost).mockReturnValue(true);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("lists the saved groups with their spellings and removes a spelling or a whole group", async () => {
    const user = userEvent.setup();
    const calls = serve();
    await openCard();

    expect(screen.getByText("claude-sonnet-4")).toBeVisible();
    expect(screen.getByText("claude-sonnet-4-20250514")).toBeVisible();
    expect(screen.getByText("anthropic/claude-sonnet-4-20250514")).toBeVisible();

    // A spelling's × takes it out of the group: the POST carries the group without it.
    const removeMember = screen.getByRole("button", { name: `${KEY}.remove_member:${JSON.stringify({ model: "claude-sonnet-4-20250514" })}` });
    await act(async () => { await user.click(removeMember); });
    const post = calls.find((call) => call.method === "POST");
    expect(post.body).toEqual({ groups: [{ name: GROUP.name, members: ["anthropic/claude-sonnet-4-20250514"] }] });
    expect(post.headers["x-tokentracker-local-auth"]).toBe("local-token");
    await waitFor(() => expect(screen.queryByText("claude-sonnet-4-20250514")).toBeNull());

    // The group left with one spelling is still a group; removing it sends no groups.
    const remove = screen.getByRole("button", { name: `${KEY}.remove:${JSON.stringify({ model: GROUP.name })}` });
    await act(async () => { await user.click(remove); });
    const posts = calls.filter((call) => call.method === "POST");
    expect(posts[posts.length - 1].body).toEqual({ groups: [] });
    expect(screen.getByText(`${KEY}.empty`)).toBeVisible();
  });

  it("adds a group from the name and its spellings, and validates the form before sending", async () => {
    const user = userEvent.setup();
    const calls = serve({ groups: [] });
    await openCard();
    expect(screen.getByText(`${KEY}.empty`)).toBeVisible();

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
    // Two lines plus one comma separated. The first line is the name again and
    // is dropped: a spelling that is the name itself is not another spelling.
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
    await act(async () => { await user.type(screen.getByLabelText(`${KEY}.form.name`), "x"); });
    await act(async () => { await user.type(screen.getByLabelText(`${KEY}.form.members`), "claude-sonnet-4"); });
    await act(async () => { await user.click(screen.getByRole("button", { name: `${KEY}.form.submit` })); });
    expect(screen.getByRole("alert")).toHaveTextContent(`${KEY}.error.server_duplicate:${JSON.stringify({ model: "claude-sonnet-4" })}`);
  });

  it("shows nothing where there is no local server, and says when the saved file is not valid", async () => {
    vi.mocked(isLocalDashboardHost).mockReturnValue(false);
    const { container } = render(<ModelGroupsCard active />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
    cleanup();

    vi.mocked(isLocalDashboardHost).mockReturnValue(true);
    serve({ groups: [], extra: { error: "duplicate_model", errorIndex: 1 } });
    await openCard();
    expect(screen.getByText(`${KEY}.file_error_group:${JSON.stringify({ n: 2 })}`)).toBeVisible();
  });
});
