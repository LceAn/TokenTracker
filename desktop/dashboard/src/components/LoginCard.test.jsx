import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginCard } from "./LoginCard.jsx";

// The login window names the server it signs in to, and says what a refusal
// from it means in the window's own words. The dashboard is told which server
// that is; saying it is the context's story.
const auth = vi.hoisted(() => ({
  connectionHost: null,
  getPublicAuthConfig: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  sendResetPasswordEmail: vi.fn(),
  refreshUser: vi.fn(),
}));

vi.mock("../contexts/InsforgeAuthContext.jsx", () => ({
  useInsforgeAuth: () => ({
    enabled: true,
    configurationError: null,
    connectionHost: auth.connectionHost,
    signedIn: false,
    refreshUser: auth.refreshUser,
    signInWithPassword: auth.signInWithPassword,
    signUp: auth.signUp,
    signInWithOAuth: vi.fn(),
    getPublicAuthConfig: auth.getPublicAuthConfig,
    sendResetPasswordEmail: auth.sendResetPasswordEmail,
    exchangeResetPasswordToken: vi.fn(),
    resetPassword: vi.fn(),
  }),
}));

vi.mock("../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
}));

vi.mock("../lib/config", () => ({
  FORK_HOSTED_BACKEND_HOST: "hosted.example.com",
  ISSUES_URL: "https://example.test/issues",
}));

vi.mock("../hooks/useLocale.js", () => ({
  useLocale: () => ({ resolvedLocale: "en" }),
}));

const INVALID_CREDENTIALS = { statusCode: 401, message: "Invalid credentials" };

function renderCard(props = {}) {
  return render(
    <MemoryRouter>
      <LoginCard {...props} />
    </MemoryRouter>,
  );
}

// The email form with an address in it, as after a person typed one.
async function renderWithEmailForm(props = {}) {
  renderCard({ initialEmail: "person@example.com", ...props });
  await waitFor(() => expect(auth.getPublicAuthConfig).toHaveBeenCalled());
  await act(async () => {});
}

const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = () => fireEvent.click(screen.getByText("login.submit.sign_in"));
const alertText = () => screen.getByRole("alert").textContent;

async function refuseSignIn() {
  auth.signInWithPassword.mockResolvedValue({ data: null, error: INVALID_CREDENTIALS });
  type("login.field.password", "not-it");
  submit();
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("login.error.refused"));
}

beforeEach(() => {
  auth.getPublicAuthConfig.mockReset();
  auth.getPublicAuthConfig.mockResolvedValue({ data: { oAuthProviders: [] }, error: null });
  auth.signInWithPassword.mockReset();
  auth.signUp.mockReset();
  auth.sendResetPasswordEmail.mockReset();
  auth.refreshUser.mockReset();
});

afterEach(cleanup);

describe("LoginCard names the server", () => {
  it("says that the official cloud is the official cloud, and where to change servers", async () => {
    auth.connectionHost = null;
    renderCard();

    expect(await screen.findByText("instance.connection.official")).toBeInTheDocument();
    expect(screen.queryByText(/instance\.connection\.destination/)).toBeNull();
  });

  it("names another server's host instead, and says nothing about the official cloud", async () => {
    auth.connectionHost = "token-api.example.com";
    renderCard();

    expect(await screen.findByText('instance.connection.destination:{"host":"token-api.example.com"}')).toBeInTheDocument();
    expect(screen.queryByText("instance.connection.official")).toBeNull();
  });

  it("keeps quiet about the official cloud where no server can be chosen, as on a hosted site", async () => {
    auth.connectionHost = null;
    const original = window.location;
    Object.defineProperty(window, "location", { value: new URL("https://www.example.com/login"), configurable: true });
    try {
      renderCard();
      // Wait for the card to finish loading its auth configuration.
      await waitFor(() => expect(auth.getPublicAuthConfig).toHaveBeenCalled());
      await act(async () => {});
      expect(screen.queryByText("instance.connection.official")).toBeNull();
    } finally {
      Object.defineProperty(window, "location", { value: original, configurable: true });
    }
  });
});

describe("LoginCard says what a refusal means", () => {
  it("does not show the server's English for a refused sign-in: it says it in the window's words and names the server", async () => {
    auth.connectionHost = "token-api.example.com";
    await renderWithEmailForm();
    await refuseSignIn();

    expect(alertText()).toBe('login.error.refusedlogin.error.refused_server:{"host":"token-api.example.com"}');
    expect(screen.queryByText(/Invalid credentials/)).toBeNull();
    expect(auth.refreshUser).not.toHaveBeenCalled();
  });

  it("says only that the email or password is wrong on the official cloud, which the top of the window already names", async () => {
    auth.connectionHost = null;
    const original = window.location;
    Object.defineProperty(window, "location", { value: new URL("https://www.example.com/login"), configurable: true });
    try {
      await renderWithEmailForm();
      await refuseSignIn();

      expect(alertText()).toBe("login.error.refused");
      expect(screen.queryByText("login.refused.change_server")).toBeNull();
    } finally {
      Object.defineProperty(window, "location", { value: original, configurable: true });
    }
  });

  it("leaves an answer that is not one of these as it came", async () => {
    auth.connectionHost = "token-api.example.com";
    await renderWithEmailForm();
    auth.signInWithPassword.mockResolvedValue({ data: null, error: new Error("Failed to fetch") });
    type("login.field.password", "not-it");
    submit();

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Failed to fetch"));
  });

  it("after a refusal offers to create an account, and keeps the address that was typed", async () => {
    auth.connectionHost = "token-api.example.com";
    await renderWithEmailForm();
    await refuseSignIn();

    fireEvent.click(screen.getByText("login.refused.create"));

    expect(screen.getByLabelText("login.field.name")).toBeInTheDocument();
    expect(screen.getByLabelText("login.field.email")).toHaveValue("person@example.com");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says where the server can be changed only where it can be: the desktop app and the local dashboard", async () => {
    const original = window.location;
    Object.defineProperty(window, "location", { value: new URL("http://127.0.0.1:17680/"), configurable: true });
    try {
      auth.connectionHost = "token-api.example.com";
      await renderWithEmailForm();
      await refuseSignIn();

      expect(screen.getByText("login.refused.change_server")).toBeInTheDocument();
    } finally {
      Object.defineProperty(window, "location", { value: original, configurable: true });
    }

    cleanup();
    Object.defineProperty(window, "location", { value: new URL("https://token.example.com/login"), configurable: true });
    try {
      auth.connectionHost = null;
      await renderWithEmailForm();
      await refuseSignIn();

      expect(screen.queryByText("login.refused.change_server")).toBeNull();
    } finally {
      Object.defineProperty(window, "location", { value: original, configurable: true });
    }
  });

  it("brings a sign-up for an email that has an account here back to sign-in, and says so", async () => {
    auth.connectionHost = "token-api.example.com";
    await renderWithEmailForm();
    fireEvent.click(screen.getByText("login.tab.sign_up"));
    auth.signUp.mockResolvedValue({ data: null, error: { statusCode: 409, message: "User already exists" } });
    type("login.field.password", "a-password");
    fireEvent.click(screen.getByText("login.submit.sign_up"));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("login.error.email_taken"));
    expect(screen.queryByLabelText("login.field.name")).toBeNull();
    expect(screen.getByLabelText("login.field.email")).toHaveValue("person@example.com");
  });
});

describe("LoginCard honours what the server can do", () => {
  it("shows no tab for creating an account where the server takes none", async () => {
    auth.getPublicAuthConfig.mockResolvedValue({ data: { oAuthProviders: [], disableSignup: true }, error: null });
    auth.connectionHost = "token-api.example.com";
    await renderWithEmailForm({ initialMode: "signup" });

    expect(screen.queryByText("login.tab.sign_up")).toBeNull();
    expect(screen.getByText("login.tab.sign_in")).toBeInTheDocument();
    expect(screen.queryByLabelText("login.field.name")).toBeNull();
  });

  it("offers no account to create after a refusal where the server takes none", async () => {
    auth.getPublicAuthConfig.mockResolvedValue({ data: { oAuthProviders: [], disableSignup: true }, error: null });
    auth.connectionHost = "token-api.example.com";
    await renderWithEmailForm();
    await refuseSignIn();

    expect(screen.queryByText("login.refused.create")).toBeNull();
  });

  it("says so itself when the server refuses a sign-up it had said was open", async () => {
    auth.connectionHost = "token-api.example.com";
    await renderWithEmailForm();
    fireEvent.click(screen.getByText("login.tab.sign_up"));
    auth.signUp.mockResolvedValue({ data: null, error: { statusCode: 403, message: "Signup is disabled" } });
    type("login.field.password", "a-password");
    fireEvent.click(screen.getByText("login.submit.sign_up"));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("login.error.signup_closed"));
    expect(screen.queryByText(/Signup is disabled/)).toBeNull();
  });
});

describe("LoginCard where the server has no mail service", () => {
  // A server that said so is remembered for the rest of the run, so each test
  // asks about its own server.
  const NO_MAIL = { statusCode: 503, message: "No email provider is configured." };
  const answerNoMail = () => auth.sendResetPasswordEmail.mockResolvedValue({ data: null, error: NO_MAIL });

  it("says so when asked for a reset, comes back to sign-in, and does not ask the server again", async () => {
    auth.connectionHost = "no-mail-1.example.com";
    await renderWithEmailForm();
    fireEvent.click(screen.getByText("login.forgot_password"));
    expect(screen.getByLabelText("login.field.email")).toHaveAttribute("id", "card-reset-email");

    answerNoMail();
    fireEvent.click(screen.getByText("reset_password.request.submit"));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("login.error.no_mail"));
    expect(alertText()).toBe("login.error.no_maillogin.error.no_mail_admin");
    // Back on the sign-in form, with the address that was typed.
    expect(screen.getByLabelText("login.field.email")).toHaveAttribute("id", "card-email");
    expect(screen.getByLabelText("login.field.email")).toHaveValue("person@example.com");

    fireEvent.click(screen.getByText("login.forgot_password"));
    expect(alertText()).toBe("login.error.no_maillogin.error.no_mail_admin");
    expect(auth.sendResetPasswordEmail).toHaveBeenCalledTimes(1);
  });

  it("says after the next refusal that the password cannot be recovered from the app, and by whom", async () => {
    auth.connectionHost = "no-mail-2.example.com";
    await renderWithEmailForm();
    fireEvent.click(screen.getByText("login.forgot_password"));
    answerNoMail();
    fireEvent.click(screen.getByText("reset_password.request.submit"));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("login.error.no_mail"));

    await refuseSignIn();

    expect(screen.getByText("login.error.no_mail_admin")).toBeInTheDocument();
  });

  it("points at the maintainer on this fork's hosted instance", async () => {
    auth.connectionHost = "hosted.example.com";
    await renderWithEmailForm();
    fireEvent.click(screen.getByText("login.forgot_password"));
    answerNoMail();
    fireEvent.click(screen.getByText("reset_password.request.submit"));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("login.error.no_mail"));
    expect(alertText()).toContain('login.error.no_mail_admin_hosted:{"url":"https://example.test/issues"}');
    // The address in that answer is a link, and it opens away from the window.
    const link = screen.getByRole("alert").querySelector("a");
    expect(link).not.toBeNull();
    expect(link.getAttribute("href")).toBe("https://example.test/issues");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noreferrer");
  });

  it("leaves a reset request that failed for another reason on its form, with the server's words", async () => {
    auth.connectionHost = "slow-mail.example.com";
    await renderWithEmailForm();
    fireEvent.click(screen.getByText("login.forgot_password"));
    auth.sendResetPasswordEmail.mockResolvedValue({ data: null, error: { statusCode: 429, message: "Too many requests" } });
    fireEvent.click(screen.getByText("reset_password.request.submit"));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Too many requests"));
    expect(screen.getByLabelText("login.field.email")).toHaveAttribute("id", "card-reset-email");
  });
});

describe("LoginCard offers the accounts the server takes", () => {
  it("gives GitHub, Google and Microsoft a button each, in the server's order, and each with its mark", async () => {
    auth.getPublicAuthConfig.mockResolvedValue({ data: { oAuthProviders: ["github", "google", "microsoft"] }, error: null });
    renderCard();
    const buttons = await screen.findAllByRole("button", { name: /login\.oauth\.continue/ });

    expect(buttons.map((button) => button.textContent)).toEqual([
      'login.oauth.continue:{"provider":"GitHub"}',
      'login.oauth.continue:{"provider":"Google"}',
      'login.oauth.continue:{"provider":"Microsoft"}',
    ]);
    // Each has a mark; Microsoft's is its four squares, in the colour of the text beside it.
    expect(buttons.map((button) => button.querySelectorAll("svg").length)).toEqual([1, 1, 1]);
    expect(buttons[2].querySelectorAll("svg rect").length).toBe(4);
  });
});

it("handles a failed configuration request and retries with distinct configured buttons", async () => {
  auth.getPublicAuthConfig.mockRejectedValueOnce(new Error("unavailable"))
    .mockResolvedValueOnce({ data: {oAuthProviders:["microsoft", "github", "microsoft"]} });
  renderCard();
  const retry = await screen.findByRole("button", {name:"login.oauth.retry"});
  expect(screen.queryByRole("button", {name:/login.oauth.continue/})).toBeNull();
  fireEvent.click(retry);
  const choices = await screen.findAllByRole("button", {name:/login.oauth.continue/});
  expect(choices).toHaveLength(2);
  expect(choices[0]).toHaveTextContent("Microsoft");
  expect(choices[1]).toHaveTextContent("GitHub");
});
