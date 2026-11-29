import { afterEach, beforeEach, expect, it, vi } from "vitest";

const local = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("./local-api-post", () => ({ postWithAuthRefresh: local.post }));

const { signInToOfficial } = await import("./official-signin");

const FIELDS = { email: "ada@example.com", password: "a-password" };
const answer = (status, body) => ({ ok: status < 400, status, json: async () => body });

beforeEach(() => local.post.mockReset());
afterEach(() => vi.clearAllMocks());

it("sends the sign-in to the local server and returns the token it got from the official cloud", async () => {
  const token = "eyJ-official-access-token";
  local.post.mockResolvedValue(answer(200, { ok: true, token, user: { id: "official-ada", email: "ada@example.com" } }));
  expect(await signInToOfficial(FIELDS)).toEqual({ ok: true, token, user: { id: "official-ada", email: "ada@example.com" } });
  expect(local.post).toHaveBeenCalledWith("/functions/tokentracker-official-signin", FIELDS);
});

it("passes the server's reason on as the error", async () => {
  for (const [status, error] of [[401, "official_signin_rejected"], [429, "official_rate_limited"], [502, "official_unreachable"], [400, "already_on_official"]]) {
    local.post.mockResolvedValue(answer(status, { ok: false, error }));
    await expect(signInToOfficial(FIELDS)).rejects.toThrow(error);
  }
  // An answer with no reason of its own still fails, naming the status.
  local.post.mockResolvedValue(answer(502, null));
  await expect(signInToOfficial(FIELDS)).rejects.toThrow("HTTP 502");
});
