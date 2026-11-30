import React from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginCard } from "./LoginCard.jsx";

// The login window names the server it signs in to. The dashboard is told
// which one that is; saying it is the context's story.
const auth = vi.hoisted(() => ({
  connectionHost: null,
  getPublicAuthConfig: vi.fn(),
}));

vi.mock("../contexts/InsforgeAuthContext.jsx", () => ({
  useInsforgeAuth: () => ({
    enabled: true,
    configurationError: null,
    connectionHost: auth.connectionHost,
    signedIn: false,
    refreshUser: vi.fn(),
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    signInWithOAuth: vi.fn(),
    getPublicAuthConfig: auth.getPublicAuthConfig,
    sendResetPasswordEmail: vi.fn(),
    exchangeResetPasswordToken: vi.fn(),
    resetPassword: vi.fn(),
  }),
}));

vi.mock("../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
}));

vi.mock("../hooks/useLocale.js", () => ({
  useLocale: () => ({ resolvedLocale: "en" }),
}));

function renderCard() {
  return render(
    <MemoryRouter>
      <LoginCard />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  auth.getPublicAuthConfig.mockReset();
  auth.getPublicAuthConfig.mockResolvedValue({ data: { oAuthProviders: [] }, error: null });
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
