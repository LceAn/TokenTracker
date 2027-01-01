import React from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NetworkSection } from "./NetworkSection.jsx";

const hookMock = vi.hoisted(() => ({
  available: true,
  loading: false,
  config: {
    mode: "manual",
    protocol: "http",
    host: "",
    port: "",
    effective: "none",
  },
  save: vi.fn(),
  testConnection: vi.fn(),
}));

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
}));

describe("NetworkSection", () => {
  beforeEach(() => {
    hookMock.available = true;
    hookMock.config = {
      mode: "manual",
      protocol: "http",
      host: "",
      port: "",
      effective: "none",
      applyError: null,
    };
    hookMock.save.mockReset();
    hookMock.testConnection.mockReset();
  });

  it("labels the fail-closed state as blocked, not as a direct connection", () => {
    hookMock.config = {
      ...hookMock.config,
      effective: "blocked",
      applyError: "invalid port",
    };
    render(<NetworkSection proxySettings={hookMock} />);

    expect(screen.getByText("settings.network.effective.blocked")).toBeTruthy();
    expect(screen.queryByText("settings.network.effective.none")).toBeNull();
  });

  it("does not save in manual mode when host and port fail validation", async () => {
    const user = userEvent.setup();
    render(<NetworkSection proxySettings={hookMock} />);

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.network.save" }));
    });

    expect(hookMock.save).not.toHaveBeenCalled();
    expect(screen.getByText("settings.network.error.host")).toBeInTheDocument();
    expect(screen.getByText("settings.network.error.port")).toBeInTheDocument();
    const host = screen.getByLabelText("settings.network.host.label");
    expect(host).toHaveFocus();
    expect(host).toHaveAccessibleDescription("settings.network.error.host");
    await user.type(host, "localhost{Enter}");
    expect(screen.getByLabelText("settings.network.port.label")).toHaveFocus();
    expect(screen.queryByText("settings.network.error.host")).toBeNull();
    expect(hookMock.save).not.toHaveBeenCalled();
  });

  it("does not save when the host includes a protocol prefix", async () => {
    const user = userEvent.setup();
    hookMock.config = {
      mode: "manual",
      protocol: "http",
      host: "http://127.0.0.1",
      port: "7890",
      effective: "none",
    };
    render(<NetworkSection proxySettings={hookMock} />);

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.network.save" }));
    });

    expect(hookMock.save).not.toHaveBeenCalled();
    expect(screen.getByText("settings.network.error.host")).toBeInTheDocument();
  });

  it("restores all the saved values, clears errors and discards without a request", async () => {
    const user = userEvent.setup();
    hookMock.config = { ...hookMock.config, host: "localhost", port: "7890" };
    render(<NetworkSection proxySettings={hookMock} />);
    const host = screen.getByLabelText("settings.network.host.label");
    await user.type(host, " bad");
    await user.click(screen.getByRole("button", { name: "settings.network.test" }));
    expect(host).toHaveFocus();
    expect(screen.getByText("settings.network.unsaved")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "settings.network.discard" }));
    expect(screen.queryByText("settings.network.unsaved")).toBeNull();
    expect(host).toHaveValue("localhost");
    expect(host).not.toHaveAttribute("aria-invalid");
    await user.click(screen.getByRole("button", { name: "settings.network.mode.off" }));
    expect(screen.queryByLabelText("settings.network.host.label")).toBeNull();
    await user.click(screen.getByRole("button", { name: "settings.network.discard" }));
    expect(screen.getByLabelText("settings.network.port.label")).toHaveValue("7890");
    expect(hookMock.testConnection).not.toHaveBeenCalled();
    expect(hookMock.save).not.toHaveBeenCalled();
  });

  it("ignores a slow connection result after editing and retrying the test", async () => {
    const user = userEvent.setup();
    hookMock.config = { ...hookMock.config, host: "localhost", port: "789" };
    let resolve;
    hookMock.testConnection.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    hookMock.testConnection.mockResolvedValueOnce({ ok: true, status: 204 });
    render(<NetworkSection proxySettings={hookMock} />);
    const test = () => screen.getByRole("button", { name: "settings.network.test" });
    await user.click(test());
    await user.type(screen.getByLabelText("settings.network.port.label"), "0");
    await user.click(test());
    expect(screen.getByText(/network.test.ok/)).toHaveTextContent("204");
    await act(async () => resolve({ ok: false, error: "old attempt" }));
    expect(screen.getByText(/network.test.ok/)).toHaveTextContent("204");
    expect(screen.queryByText(/old attempt/)).toBeNull();
    expect(hookMock.save).not.toHaveBeenCalled();
  });

  it("saves once on Enter and locks the draft until the response arrives", async () => {
    const user = userEvent.setup();
    hookMock.config = { ...hookMock.config, host: "localhost", port: "789" };
    let resolve;
    hookMock.save.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    render(<NetworkSection proxySettings={hookMock} />);
    const port = screen.getByLabelText("settings.network.port.label");
    await user.type(port, "0{Enter}");
    expect(hookMock.save).toHaveBeenCalledTimes(1);
    expect(hookMock.save).toHaveBeenCalledWith(expect.objectContaining({ port: "7890" }));
    expect(port).toBeDisabled();
    expect(screen.getByRole("button", { name: "settings.network.mode.off" })).toBeDisabled();
    await act(async () => resolve({}));
    expect(port).toBeEnabled();
    expect(screen.getByText("settings.network.saved")).toBeVisible();
  });

  it("surfaces a last-apply failure from the local API", () => {
    hookMock.config = {
      mode: "manual",
      protocol: "socks5",
      host: "127.0.0.1",
      port: "7890",
      effective: "manual",
      applyError: "bad url",
    };
    render(<NetworkSection proxySettings={hookMock} />);
    expect(screen.getByRole("alert")).toHaveTextContent("settings.network.apply_error");
  });

  it("does not render save button by default when mode has not changed", () => {
    hookMock.config = {
      mode: "system",
      protocol: "http",
      host: "",
      port: "",
      effective: "system",
      applyError: null,
    };
    render(<NetworkSection proxySettings={hookMock} />);
    expect(screen.queryByRole("button", { name: "settings.network.save" })).toBeNull();
  });

  it("shows saved feedback for system mode (outside the manual-only branch)", async () => {
    const user = userEvent.setup();
    hookMock.config = {
      mode: "off",
      protocol: "http",
      host: "",
      port: "",
      effective: "none",
      applyError: null,
    };
    hookMock.save.mockResolvedValue({});
    render(<NetworkSection proxySettings={hookMock} />);

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.network.mode.system" }));
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.network.save" }));
    });

    expect(hookMock.save).toHaveBeenCalled();
    expect(screen.getByText("settings.network.saved")).toBeInTheDocument();
  });

  it("shows saved feedback for off mode", async () => {
    const user = userEvent.setup();
    hookMock.config = {
      mode: "system",
      protocol: "http",
      host: "",
      port: "",
      effective: "system",
      applyError: null,
    };
    hookMock.save.mockResolvedValue({});
    render(<NetworkSection proxySettings={hookMock} />);

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.network.mode.off" }));
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.network.save" }));
    });

    expect(hookMock.save).toHaveBeenCalled();
    expect(screen.getByText("settings.network.saved")).toBeInTheDocument();
  });

  it("shows an error alert with the backend reason when save() throws", async () => {
    const user = userEvent.setup();
    hookMock.config = {
      mode: "manual",
      protocol: "http",
      host: "127.0.0.1",
      port: "7890",
      effective: "none",
      applyError: null,
    };
    hookMock.save.mockRejectedValue(new Error("bind failed"));
    render(<NetworkSection proxySettings={hookMock} />);

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.network.save" }));
    });

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("settings.network.save_error");
    expect(alert).toHaveTextContent("bind failed");
  });

  it("uses the unprotected copy key when the thrown error is flagged unprotected", async () => {
    const user = userEvent.setup();
    hookMock.config = {
      mode: "manual",
      protocol: "http",
      host: "127.0.0.1",
      port: "7890",
      effective: "none",
      applyError: null,
    };
    const err = new Error("blocking failed too");
    err.unprotected = true;
    hookMock.save.mockRejectedValue(err);
    render(<NetworkSection proxySettings={hookMock} />);

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.network.save" }));
    });

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("settings.network.save_error_unprotected");
    expect(alert).toHaveTextContent("blocking failed too");
  });
});
