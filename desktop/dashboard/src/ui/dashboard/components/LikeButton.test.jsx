import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LikeButton } from "./LikeButton.jsx";

const api = vi.hoisted(() => ({ read: null }));
vi.mock("../../../lib/api", () => ({
  getProfileLikes: (...args) => api.read(...args),
  setProfileLike: vi.fn(),
}));
// One account for the whole test, as the app has: its token getter does not change between renders.
const account = vi.hoisted(() => ({ signedIn: false, getAccessToken: async () => null }));
vi.mock("../../../contexts/InsforgeAuthContext", () => ({ useInsforgeAuth: () => account }));

const failure = (status, reason) => {
  const error = new Error("the request failed");
  if (status) error.status = status;
  if (reason) error.reason = reason;
  throw error;
};

describe("the like button of a profile", () => {
  beforeEach(() => { api.read = null; });

  it("shows the count the server keeps", async () => {
    api.read = async () => ({ count: 7, liked: true });
    render(<LikeButton userId="u1" />);
    expect(await screen.findByRole("button", { name: "Unlike profile" })).toHaveTextContent("7");
  });

  it("stays, counting nothing, when the server failed for a reason of its own", async () => {
    api.read = async () => failure(500);
    render(<LikeButton userId="u1" />);
    const button = await screen.findByRole("button", { name: "Like profile" });
    await waitFor(() => expect(button).toHaveTextContent("0"));
  });

  it("is not drawn where the server has no likes at all", async () => {
    // An instance deployed without the function: a button there would count
    // nothing and forget every press.
    api.read = async () => failure(404, "Function not found or not active");
    const { container } = render(<LikeButton userId="u1" />);
    await waitFor(() => expect(container.querySelector("button")).toBeNull());
  });
});
