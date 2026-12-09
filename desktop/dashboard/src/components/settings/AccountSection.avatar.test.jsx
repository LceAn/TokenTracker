import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setCopyLocale } from "../../lib/copy";
import { AccountSection } from "./AccountSection.jsx";

const state = vi.hoisted(() => ({ settings: vi.fn() }));
vi.mock("./useAccountProfileSettings.js", () => ({ useAccountProfileSettings: state.settings }));
vi.mock("./OfficialAccountCard.jsx", () => ({ OfficialAccountCard: () => null }));
// The cloud service is a page of the Profile section and stays mounted behind
// the page shown; it is not what these tests are about.
vi.mock("./CloudSection.jsx", async () => {
  const { CLOUD_VIEW, CLOUD_VIEWS, isCloudView } = await vi.importActual("./CloudSection.jsx");
  return { CLOUD_VIEW, CLOUD_VIEWS, isCloudView, CloudSection: () => null };
});

const signedIn = (avatar) => ({
  enabled: true,
  signedIn: true,
  userId: "u1",
  email: "person@example.com",
  name: { displayName: "Ada Lovelace", customDisplayName: "" },
  github: {},
  publicProfileOn: false,
  publicProfileAvailable: true,
  handlePublicProfileToggle: vi.fn(),
  getAccessToken: async () => "token",
  connectionHost: "token.api",
  avatar,
});

beforeEach(() => {
  setCopyLocale("en");
  window.__TOKENTRACKER_RUNTIME_CONFIG__ = { baseUrl: "https://token-api.example.com", anonKey: `anon_${"a".repeat(40)}` };
});
afterEach(() => {
  cleanup();
  delete window.__TOKENTRACKER_RUNTIME_CONFIG__;
});

it("shows the initial until a picture is set, then the picture", () => {
  state.settings.mockReturnValue(signedIn({ url: "", saving: false, problem: null, choose: vi.fn(), remove: vi.fn() }));
  const { container, unmount } = render(<MemoryRouter><AccountSection /></MemoryRouter>);
  expect(screen.getByTestId("account-avatar")).toHaveTextContent("A");
  expect(container.querySelector("img")).toBeNull();
  unmount();

  state.settings.mockReturnValue(signedIn({
    url: "data:image/webp;base64,AAAA", saving: false, problem: null, choose: vi.fn(), remove: vi.fn(),
  }));
  const second = render(<MemoryRouter><AccountSection /></MemoryRouter>);
  expect(second.container.querySelector("img")).toHaveAttribute("src", "data:image/webp;base64,AAAA");
});

it("hands a picked file to the avatar action", () => {
  const choose = vi.fn();
  state.settings.mockReturnValue(signedIn({ url: "", saving: false, problem: null, choose, remove: vi.fn() }));
  const { container } = render(<MemoryRouter><AccountSection /></MemoryRouter>);

  const input = container.querySelector('input[type="file"]');
  const file = new File(["x"], "me.png", { type: "image/png" });
  fireEvent.change(input, { target: { files: [file] } });

  expect(choose).toHaveBeenCalledWith(file);
});

it("offers removal only when there is a picture", () => {
  const remove = vi.fn();
  state.settings.mockReturnValue(signedIn({
    url: "data:image/webp;base64,AAAA", saving: false, problem: null, choose: vi.fn(), remove,
  }));
  render(<MemoryRouter><AccountSection /></MemoryRouter>);

  fireEvent.click(screen.getByRole("button", { name: "Use default" }));
  expect(remove).toHaveBeenCalledTimes(1);
});

it("says why a file was refused", () => {
  state.settings.mockReturnValue(signedIn({
    url: "", saving: false, problem: "size", choose: vi.fn(), remove: vi.fn(),
  }));
  render(<MemoryRouter><AccountSection /></MemoryRouter>);
  expect(screen.getByText("That image is over 8 MB. Try a smaller one.")).toBeInTheDocument();
});
