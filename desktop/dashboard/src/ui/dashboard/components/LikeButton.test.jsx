import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LikeButton } from "./LikeButton.jsx";

const api = vi.hoisted(() => ({ read: null, probe: null }));
vi.mock("../../../lib/api", () => ({
  getProfileLikes: (...args) => api.read(...args),
  probeInstanceFunction: (...args) => api.probe(...args),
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

// The button on one profile, as the page draws it.
function shown() {
  return render(<LikeButton userId="u1" />);
}

describe("the like button of a profile", () => {
  beforeEach(() => { api.read = null; api.probe = null; });

  it("shows the count the server keeps", async () => {
    api.read = async () => ({ count: 7, liked: true });
    shown();
    expect(await screen.findByRole("button", { name: "Unlike profile" })).toHaveTextContent("7");
  });

  it("stays, counting nothing, when the server failed for a reason of its own", async () => {
    api.read = async () => failure(500);
    api.probe = async () => true;
    shown();
    const button = await screen.findByRole("button", { name: "Like profile" });
    await waitFor(() => expect(button).toHaveTextContent("0"));
  });

  it("is not drawn where the server has no likes at all", async () => {
    // An instance deployed without the function: a button there would count
    // nothing and forget every press.
    api.read = async () => failure(404, "Function not found or not active");
    const { container } = shown();
    await waitFor(() => expect(container.querySelector("button")).toBeNull());
  });

  it("is not drawn either when the first ask was lost and the instance has no likes", async () => {
    // A request that never arrived says nothing about the instance; a second,
    // answered, does. Seen on the hosted instance when the line dropped for a moment.
    api.read = async () => failure(0);
    api.probe = async () => false;
    const { container } = shown();
    await waitFor(() => expect(container.querySelector("button")).toBeNull());
  });

  it("stays, counting nothing, when neither ask gets an answer", async () => {
    api.read = async () => failure(0);
    api.probe = async () => null;
    shown();
    const button = await screen.findByRole("button", { name: "Like profile" });
    await waitFor(() => expect(button).toHaveTextContent("0"));
  });
});
