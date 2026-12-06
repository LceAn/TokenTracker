import { describe, expect, it, vi } from "vitest";
import { describeAuthError, noMailAnswer, serverCanResetByMail, whoRecoversAccounts } from "./auth-error.js";

// The server answers in English and with the same words for more than one
// situation; these tests read the answers as the window shows them.
const config = vi.hoisted(() => ({
  FORK_HOSTED_BACKEND_HOST: "hosted.example.com",
  ISSUES_URL: "https://example.test/issues",
}));

vi.mock("./copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
}));

vi.mock("./config", () => config);

const refused = { statusCode: 401, message: "Invalid credentials" };

describe("describeAuthError", () => {
  it("names the server that refused a sign-in", () => {
    expect(describeAuthError(refused, { action: "signin", host: "token-api.example.com" })).toEqual({
      kind: "refused",
      line: "login.error.refused",
      detail: 'login.error.refused_server:{"host":"token-api.example.com"}',
    });
  });

  it("leaves the official cloud to the note that is already at the top of the window", () => {
    expect(describeAuthError(refused, { action: "signin", host: null })).toEqual({
      kind: "refused",
      line: "login.error.refused",
      detail: undefined,
    });
  });

  it("does not read the same status as a refusal when something else was asked for", () => {
    expect(describeAuthError(refused, { action: "signup", host: "token-api.example.com" })).toBeNull();
    expect(describeAuthError(refused, { action: "reset", host: "token-api.example.com" })).toBeNull();
  });

  it("says an account exists when sign-up is refused for it", () => {
    const answer = describeAuthError({ statusCode: 409, message: "User already exists" }, { action: "signup", host: "a.example.com" });
    expect(answer.kind).toBe("email_taken");
    expect(answer.line).toBe("login.error.email_taken");
    expect(answer.detail).toBeUndefined();
  });

  it("says when a server takes no new accounts", () => {
    const answer = describeAuthError({ statusCode: 403, message: "Signup is disabled" }, { action: "signup", host: "a.example.com" });
    expect(answer).toEqual({ kind: "signup_closed", line: "login.error.signup_closed" });
  });

  it("reads 'no email provider' only as an answer to a reset request", () => {
    const error = { statusCode: 503, message: "No email provider is configured." };
    expect(describeAuthError(error, { action: "reset", host: "b.example.com" })).toEqual({
      kind: "no_mail",
      line: "login.error.no_mail",
      detail: "login.error.no_mail_admin",
    });
    expect(describeAuthError(error, { action: "signup", host: "c.example.com" })).toBeNull();
    expect(serverCanResetByMail("c.example.com")).toBe(true);
  });

  it("leaves any other answer as it came", () => {
    expect(describeAuthError({ statusCode: 500, message: "Something else" }, { action: "signin", host: "a.example.com" })).toBeNull();
    expect(describeAuthError({ statusCode: 401, message: "Token expired" }, { action: "signin", host: "a.example.com" })).toBeNull();
    expect(describeAuthError(null, { action: "signin", host: "a.example.com" })).toBeNull();
    expect(describeAuthError(new Error("Failed to fetch"), { action: "signin", host: "a.example.com" })).toBeNull();
  });
});

describe("a server without a mail service", () => {
  it("is remembered from its answer, so a password is not offered for recovery by mail there again", () => {
    expect(serverCanResetByMail("d.example.com")).toBe(true);
    describeAuthError({ statusCode: 503, message: "No email provider is configured." }, { action: "reset", host: "d.example.com" });
    expect(serverCanResetByMail("d.example.com")).toBe(false);
    // Another server is not judged by it.
    expect(serverCanResetByMail("e.example.com")).toBe(true);
  });

  it("is then named where a password would have to be recovered: after a sign-up for an account that exists", () => {
    const answer = describeAuthError({ statusCode: 409, message: "User already exists" }, { action: "signup", host: "d.example.com" });
    expect(answer.detail).toBe("login.error.no_mail_admin");
  });

  it("is answered without asking the server again", () => {
    expect(noMailAnswer("f.example.com")).toEqual({
      kind: "no_mail",
      line: "login.error.no_mail",
      detail: "login.error.no_mail_admin",
    });
    expect(serverCanResetByMail("f.example.com")).toBe(false);
  });

  it("does not keep the official cloud and a named server apart for nothing: each is remembered on its own", () => {
    noMailAnswer(null);
    expect(serverCanResetByMail(null)).toBe(false);
    expect(serverCanResetByMail("g.example.com")).toBe(true);
  });
});

describe("who recovers an account", () => {
  it("is whoever runs the server", () => {
    expect(whoRecoversAccounts("token-api.example.com")).toBe("login.error.no_mail_admin");
  });

  it("is the maintainer on this fork's hosted instance, reached through the repository", () => {
    expect(whoRecoversAccounts("hosted.example.com")).toBe('login.error.no_mail_admin_hosted:{"url":"https://example.test/issues"}');
  });
});
