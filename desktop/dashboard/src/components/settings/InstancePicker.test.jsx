import React from "react";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InstancePicker } from "./InstancePicker.jsx";

const resetMock = vi.hoisted(() => vi.fn());

vi.mock("../../lib/insforge-config", () => ({
  resetInsforgeClientForInstanceChange: resetMock,
}));

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
  getCopyLocale: () => "zh-CN",
}));

const OFFICIAL = "https://srctyff5.us-east.insforge.app";
const HOSTED = {
  id: "lcean",
  baseUrl: "https://token-api.lcean.com",
  dashboardUrl: "https://token.lcean.com",
};
const SELF_HOSTED = "https://insforge.self.example.com";
const ANON_KEY = `anon_${"a".repeat(40)}`;

function makeInstance(overrides = {}) {
  return {
    available: true,
    loading: false,
    config: {
      baseUrl: OFFICIAL,
      officialUrl: OFFICIAL,
      custom: false,
      preset: null,
      presets: [HOSTED],
      dashboardUrl: "",
      anonKeySet: true,
      configurationError: null,
      ...overrides.config,
    },
    save: vi.fn().mockResolvedValue({ ok: true }),
    test: vi.fn().mockResolvedValue({ reachable: true, status: 200, error: null }),
    ...overrides,
  };
}

const hostedConfig = {
  officialUrl: OFFICIAL,
  baseUrl: HOSTED.baseUrl,
  custom: true,
  preset: HOSTED.id,
  presets: [HOSTED],
  dashboardUrl: HOSTED.dashboardUrl,
};
const customConfig = {
  officialUrl: OFFICIAL,
  baseUrl: SELF_HOSTED,
  custom: true,
  preset: null,
  presets: [HOSTED],
  dashboardUrl: SELF_HOSTED,
};

function mount(overrides) {
  return render(<InstancePicker instance={makeInstance(overrides)} />);
}

function tab(name) {
  return screen.getByRole("tab", { name });
}

// A completed save reloads the page 600 ms later. Waiting for it here keeps
// that timer out of the next test, where it would count against that test.
async function savedAndReloaded() {
  await waitFor(() => expect(window.location.reload).toHaveBeenCalledTimes(1));
}

describe("InstancePicker", () => {
  beforeEach(() => {
    resetMock.mockReset();
    vi.stubGlobal("location", { ...window.location, reload: vi.fn() });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders nothing without the local instance API, and a loading line while that is still being established", () => {
    const gone = mount({ available: false, loading: false });
    expect(gone.container.textContent).toBe("");
    gone.unmount();

    mount({ available: false, loading: true });
    expect(screen.getByRole("status").textContent).toBe("settings.instance.loading");
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("offers the official cloud, the fork's hosted instance and self-hosting, with the official cloud selected", () => {
    render(<InstancePicker instance={makeInstance()} />);

    const group = screen.getByRole("tablist", { name: "settings.instance.title" });
    const names = within(group).getAllByRole("tab").map((node) => node.textContent);
    expect(names).toEqual([
      "settings.instance.official",
      "settings.instance.option.hosted",
      "settings.instance.option.custom",
    ]);
    expect(tab("settings.instance.official").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("settings.instance.badge.official")).toBeTruthy();
    expect(screen.queryByLabelText("settings.instance.field.url")).toBeNull();
  });

  it("says the hosted instance is free for good and shows whether it answers", async () => {
    const instance = makeInstance({ config: hostedConfig });
    render(<InstancePicker instance={instance} />);
    await act(async () => {});

    expect(tab("settings.instance.option.hosted").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("cloud.hosted.free_forever")).toBeTruthy();
    expect(screen.getByText("cloud.hosted.note")).toBeTruthy();
    expect(screen.getByText("token-api.lcean.com")).toBeTruthy();
    expect(instance.test).toHaveBeenCalledWith(HOSTED.baseUrl);
    expect(screen.getByText("settings.instance.health.ok")).toBeTruthy();
  });

  it("switches to the hosted instance by name and reloads", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    render(<InstancePicker instance={instance} />);

    await act(async () => {
      await user.click(tab("settings.instance.option.hosted"));
    });

    // The page never sees the instance's key: the local server fills it in.
    expect(instance.save).toHaveBeenCalledWith({ preset: "lcean" });
    expect(resetMock).toHaveBeenCalledTimes(1);
    await savedAndReloaded();
  });

  it("asks a signed-in user to confirm before leaving their current server", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    render(<InstancePicker instance={instance} signedIn />);

    await act(async () => {
      await user.click(tab("settings.instance.option.hosted"));
    });
    expect(instance.save).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog").textContent).toContain("settings.instance.confirm.title");

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.confirm.confirm" }));
    });
    expect(instance.save).toHaveBeenCalledWith({ preset: "lcean" });
    expect(resetMock).toHaveBeenCalledTimes(1);
    await savedAndReloaded();
  });

  it("lets a signed-in user back out of a switch without saving", async () => {
    const user = userEvent.setup();
    const instance = makeInstance({ config: hostedConfig });
    render(<InstancePicker instance={instance} signedIn />);

    await act(async () => {
      await user.click(tab("settings.instance.official"));
    });
    expect(instance.save).not.toHaveBeenCalled();
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "shared.action.cancel" }));
    });
    expect(instance.save).not.toHaveBeenCalled();
    expect(resetMock).not.toHaveBeenCalled();
  });

  it("returns to the official cloud from a self-hosted server", async () => {
    const user = userEvent.setup();
    const instance = makeInstance({ config: customConfig });
    render(<InstancePicker instance={instance} />);

    expect(screen.getByText(SELF_HOSTED)).toBeTruthy();
    expect(screen.getByText("settings.instance.badge.selfHosted")).toBeTruthy();
    // The selected tab names the server rather than just saying "self-hosted".
    expect(tab(`settings.instance.option.customCurrent:{"host":"insforge.self.example.com"}`).getAttribute("aria-selected")).toBe("true");

    await act(async () => {
      await user.click(tab("settings.instance.official"));
    });
    expect(instance.save).toHaveBeenCalledWith({ baseUrl: OFFICIAL });
    await savedAndReloaded();
  });

  it("opens a form for a self-hosted server instead of switching, then saves what was entered", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    render(<InstancePicker instance={instance} />);

    await act(async () => {
      await user.click(tab("settings.instance.option.custom"));
    });
    // Nothing to switch to yet: the official cloud stays selected.
    expect(instance.save).not.toHaveBeenCalled();
    expect(tab("settings.instance.official").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("link", { name: "settings.instance.guide" }).getAttribute("href"))
      .toBe("https://github.com/LceAn/TokenTracker/blob/main/server/README.md");

    await act(async () => {
      await user.type(screen.getByLabelText("settings.instance.field.url"), SELF_HOSTED);
      await user.type(screen.getByLabelText("settings.instance.field.anonKey"), ANON_KEY);
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.action.save" }));
    });
    expect(instance.save).toHaveBeenCalledWith({ baseUrl: SELF_HOSTED, anonKey: ANON_KEY });
    expect(resetMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toBe("settings.instance.applied");
    await savedAndReloaded();
  });

  it("closes the form without saving when cancelled", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    render(<InstancePicker instance={instance} />);

    await act(async () => {
      await user.click(tab("settings.instance.option.custom"));
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "shared.action.cancel" }));
    });
    expect(screen.queryByLabelText("settings.instance.field.url")).toBeNull();
    expect(instance.save).not.toHaveBeenCalled();
  });

  it("probes the entered address and reports both outcomes", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    render(<InstancePicker instance={instance} />);

    await act(async () => {
      await user.click(tab("settings.instance.option.custom"));
    });
    await act(async () => {
      await user.type(screen.getByLabelText("settings.instance.field.url"), SELF_HOSTED);
    });

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.action.test" }));
    });
    expect(instance.test).toHaveBeenCalledWith(SELF_HOSTED);
    expect(screen.getByRole("status").textContent).toBe('settings.instance.test.ok:{"status":200}');

    instance.test.mockResolvedValue({ reachable: false, status: null, error: "unreachable" });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.action.test" }));
    });
    expect(screen.getByRole("status").textContent).toBe("settings.instance.test.unreachable");

    // A certificate problem gets the message that points at the certificate.
    instance.test.mockResolvedValue({ reachable: false, status: null, error: "certificate" });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.action.test" }));
    });
    expect(screen.getByRole("status").textContent).toBe("settings.instance.test.certificate");
  });

  it("asks a signed-in user to confirm a switch to the server they typed", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    render(<InstancePicker instance={instance} signedIn />);

    await act(async () => {
      await user.click(tab("settings.instance.option.custom"));
    });
    await act(async () => {
      await user.type(screen.getByLabelText("settings.instance.field.url"), SELF_HOSTED);
      await user.type(screen.getByLabelText("settings.instance.field.anonKey"), ANON_KEY);
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.action.save" }));
    });
    // No save yet — the switch drops the signed-in session, so confirm first.
    expect(instance.save).not.toHaveBeenCalled();
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.confirm.confirm" }));
    });
    expect(instance.save).toHaveBeenCalledWith({ baseUrl: SELF_HOSTED, anonKey: ANON_KEY });
    await savedAndReloaded();
  });

  it("still confirms when a signed-in user only changes the anon key", async () => {
    const user = userEvent.setup();
    const instance = makeInstance({ config: customConfig });
    render(<InstancePicker instance={instance} signedIn />);

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.action.edit" }));
    });
    await act(async () => {
      await user.type(screen.getByLabelText("settings.instance.field.anonKey"), ANON_KEY);
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.action.save" }));
    });
    // A new key invalidates the session material on the same server.
    expect(instance.save).not.toHaveBeenCalled();
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.confirm.confirm" }));
    });
    expect(instance.save).toHaveBeenCalledWith({ baseUrl: SELF_HOSTED, anonKey: ANON_KEY });
    await savedAndReloaded();
  });

  it("does not treat a trailing slash as a different server", async () => {
    const user = userEvent.setup();
    const instance = makeInstance({ config: customConfig });
    render(<InstancePicker instance={instance} signedIn />);

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.action.edit" }));
    });
    // The field is prefilled with the active server; append a trailing slash.
    await act(async () => {
      await user.type(screen.getByLabelText("settings.instance.field.url"), "/");
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.action.save" }));
    });
    // Same server modulo the trailing slash and no key change: save directly.
    expect(instance.save).toHaveBeenCalledWith({ baseUrl: `${SELF_HOSTED}/`, anonKey: "" });
    expect(screen.queryByRole("dialog")).toBeNull();
    await savedAndReloaded();
  });

  it("treats a bare domain as https", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    render(<InstancePicker instance={instance} />);

    await act(async () => {
      await user.click(tab("settings.instance.option.custom"));
    });
    await act(async () => {
      await user.type(screen.getByLabelText("settings.instance.field.url"), "insforge.bare.example.com");
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.action.test" }));
    });
    expect(instance.test).toHaveBeenCalledWith("https://insforge.bare.example.com");

    await act(async () => {
      await user.type(screen.getByLabelText("settings.instance.field.anonKey"), ANON_KEY);
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.action.save" }));
    });
    expect(instance.save).toHaveBeenCalledWith({ baseUrl: "https://insforge.bare.example.com", anonKey: ANON_KEY });
    await savedAndReloaded();
  });

  it("maps API rejection reasons to localized messages and does not reload", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    instance.save.mockRejectedValue(new Error("instance_anon_key_required"));
    render(<InstancePicker instance={instance} />);

    await act(async () => {
      await user.click(tab("settings.instance.option.custom"));
    });
    await act(async () => {
      await user.type(screen.getByLabelText("settings.instance.field.url"), SELF_HOSTED);
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.action.save" }));
    });
    expect(screen.getByRole("alert").textContent).toBe("settings.instance.error.keyRequired");
    expect(resetMock).not.toHaveBeenCalled();
    expect(window.location.reload).not.toHaveBeenCalled();
  });

  it("shows a persisted server it has no preset for as self-hosted, and flags a broken configuration", () => {
    // A saved hosted instance on a page that did not receive the preset list.
    render(<InstancePicker instance={makeInstance({ config: { ...hostedConfig, presets: [] } })} />);
    expect(screen.getByText(HOSTED.baseUrl)).toBeTruthy();
    expect(screen.getByText("settings.instance.badge.selfHosted")).toBeTruthy();
    expect(screen.queryByText("cloud.hosted.free_forever")).toBeNull();
  });

  it("shows a broken saved configuration instead of hiding it", () => {
    render(<InstancePicker instance={makeInstance({ config: { ...customConfig, configurationError: "invalid_insforge_base_url" } })} />);
    expect(screen.getByText("settings.instance.error.invalidConfig")).toBeTruthy();
  });

  it("shows an unreachable server as such", async () => {
    const instance = makeInstance({ config: hostedConfig });
    instance.test.mockResolvedValue({ reachable: false, status: null, error: "unreachable" });
    render(<InstancePicker instance={instance} />);
    await act(async () => {});
    expect(screen.getByText("settings.instance.health.unreachable")).toBeTruthy();
  });
});
