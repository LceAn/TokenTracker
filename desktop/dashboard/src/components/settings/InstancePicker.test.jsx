import React from "react";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InstancePicker } from "./InstancePicker.jsx";
import { clearInstanceSwitch } from "../../lib/instance-switch-notice";
import { LoginModalProvider, useLoginModal } from "../../contexts/LoginModalContext.jsx";

// The test DOM has no pointer events; choosing from the list by keyboard
// makes the list's library send one, so this is the least it needs of them.
if (!window.PointerEvent) {
  window.PointerEvent = class PointerEvent extends window.MouseEvent {
    constructor(type, init) {
      super(type, init);
      this.pointerId = init?.pointerId ?? 0;
      this.pointerType = init?.pointerType ?? "";
      this.isPrimary = init?.isPrimary ?? false;
    }
  };
}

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

// The instance APIs made during the test at hand, so that the test's end can
// tell whether a save went through (see afterEach).
const instances = [];

function makeInstance(overrides = {}) {
  const instance = {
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
    createAccount: vi.fn().mockResolvedValue({ verification: false }),
    ...overrides,
  };
  instances.push(instance);
  return instance;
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

const TITLE = "settings.instance.title";
const OFFICIAL_LABEL = "settings.instance.official";
const CUSTOM_LABEL = "settings.instance.option.custom";
const OFFICIAL_HOST = "srctyff5.us-east.insforge.app";
// What the button says after a server's name: its address. The copy module is
// replaced, so this is the key with its parameter; the space is the one the
// picker puts before an address that does not open with a bracket of its own.
const withHost = (host) => ` settings.instance.withHost:{"host":"${host}"}`;
const trigger = () => screen.getByRole("combobox", { name: TITLE });

// Opens the list of servers and picks the one whose name is `label`.
async function choose(user, label) {
  await act(async () => {
    await user.click(trigger());
  });
  const listbox = await screen.findByRole("listbox", { name: TITLE });
  const options = within(listbox).getAllByRole("option");
  const option = options.find((node) => node.textContent.startsWith(label));
  if (!option) {
    throw new Error(`no server is called ${label} here: ${options.map((node) => node.textContent).join(" | ")}`);
  }
  await act(async () => {
    await user.click(option);
  });
}

// A completed save reloads the page 600 ms later. Waiting for it here keeps
// that timer out of the next test, where it would count against that test.
async function savedAndReloaded() {
  await waitFor(() => expect(window.location.reload).toHaveBeenCalledTimes(1));
}

// Whether one of the test's saves went through, which is what reloads the
// page. A save the local API refused does not.
async function saved() {
  const outcomes = await Promise.allSettled(instances.flatMap((instance) => instance.save.mock.results.map((result) => result.value)));
  return outcomes.some((outcome) => outcome.status === "fulfilled");
}

const NOTICE_KEY = "tokentracker_instance_switch_v1";
const notice = () => JSON.parse(window.sessionStorage.getItem(NOTICE_KEY));
const HOSTED_LABEL = "settings.instance.option.hosted";
const WIZARD_TITLE = `settings.instance.wizard.title:{"target":"${HOSTED_LABEL}"}`;

// Records what the note's sign-in button asks the login dialog for.
function NoticeHarness() {
  const modal = useLoginModal();
  return (
    <>
      <InstancePicker instance={makeInstance()} />
      <output data-testid="request">
        {modal.request ? JSON.stringify({ email: modal.request.email, subtitle: modal.request.subtitle }) : ""}
      </output>
    </>
  );
}

describe("InstancePicker", () => {
  beforeEach(() => {
    resetMock.mockReset();
    instances.length = 0;
    vi.stubGlobal("location", { ...window.location, reload: vi.fn() });
    sessionStorage.clear();
    clearInstanceSwitch();
  });

  afterEach(async () => {
    cleanup();
    // A save that went through reloads the page. A test that saved and ended
    // before that has the reload waited for here: left running, it goes off in
    // the next test and counts against that one — on a slow machine it went
    // off in the one that asserts there is none.
    if (await saved()) {
      await waitFor(() => expect(window.location.reload).toHaveBeenCalled(), { timeout: 3000 });
    }
    sessionStorage.clear();
    clearInstanceSwitch();
    vi.unstubAllGlobals();
  });

  it("renders nothing without the local instance API, and a loading line while that is still being established", () => {
    const gone = mount({ available: false, loading: false });
    expect(gone.container.textContent).toBe("");
    gone.unmount();

    mount({ available: false, loading: true });
    expect(screen.getByRole("status").textContent).toBe("settings.instance.loading");
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("offers the official cloud, the fork's hosted instance and self-hosting, each with what tells it apart, the official cloud chosen", async () => {
    const user = userEvent.setup();
    render(<InstancePicker instance={makeInstance()} />);

    // The button names the current server and its address; the list opens only when asked for.
    expect(trigger().textContent).toBe(`${OFFICIAL_LABEL}${withHost(OFFICIAL_HOST)}`);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByText("settings.instance.badge.official")).toBeTruthy();
    expect(screen.queryByLabelText("settings.instance.field.url")).toBeNull();

    await act(async () => {
      await user.click(trigger());
    });
    const listbox = await screen.findByRole("listbox", { name: TITLE });
    const choices = within(listbox).getAllByRole("option");
    // A hosted instance is named by where its web page is, which is the
    // address people know it by; self-hosting is not a server yet.
    expect(choices.map((node) => node.textContent)).toEqual([
      `${OFFICIAL_LABEL}${OFFICIAL_HOST}`,
      `${HOSTED_LABEL}token.lcean.com`,
      `${CUSTOM_LABEL}settings.instance.option.customHint`,
    ]);
    expect(choices[0]).toHaveAttribute("aria-selected", "true");
    expect(choices[1]).toHaveAttribute("aria-selected", "false");
  });

  it("keeps the server when the one chosen is the one already in use", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    render(<InstancePicker instance={instance} />);

    await choose(user, OFFICIAL_LABEL);

    expect(instance.save).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(trigger().textContent).toBe(`${OFFICIAL_LABEL}${withHost(OFFICIAL_HOST)}`);
  });

  it("opens the list from the keyboard and moves through it", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    render(<InstancePicker instance={instance} />);

    act(() => {
      trigger().focus();
    });
    await act(async () => {
      await user.keyboard("{ArrowDown}");
    });
    const listbox = await screen.findByRole("listbox", { name: TITLE });
    expect(within(listbox).getAllByRole("option")).toHaveLength(3);
    // The list starts on the server in use; one down is the hosted instance.
    await act(async () => {
      await user.keyboard("{ArrowDown}");
    });
    await act(async () => {
      await user.keyboard("{Enter}");
    });

    expect(instance.save).toHaveBeenCalledWith({ preset: "lcean" });
    await savedAndReloaded();
  });

  it("says the hosted instance is free for good and shows whether it answers", async () => {
    const instance = makeInstance({ config: hostedConfig });
    // The server is asked how it is only for someone signed in to it.
    render(<InstancePicker instance={instance} signedIn />);
    await act(async () => {});

    // The button names the instance by where its web page is.
    expect(trigger().textContent).toBe(`${HOSTED_LABEL}${withHost("token.lcean.com")}`);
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

    await choose(user, "settings.instance.option.hosted");

    // The page never sees the instance's key: the local server fills it in.
    expect(instance.save).toHaveBeenCalledWith({ preset: "lcean" });
    expect(resetMock).toHaveBeenCalledTimes(1);
    await savedAndReloaded();
  });

  it("walks a signed-in user through leaving their current server", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    render(<InstancePicker instance={instance} signedIn />);

    await choose(user, HOSTED_LABEL);
    // Nothing is saved until the wizard is answered.
    expect(instance.save).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: WIZARD_TITLE });
    expect(dialog.textContent).toContain('settings.instance.wizard.signOutNote:{"current":"settings.instance.official"}');
    // Opening an account is the first choice; having one there is the other.
    expect(within(dialog).getByRole("radio", { name: /^settings\.instance\.wizard\.create\.title/ })).toBeChecked();
    expect(within(dialog).getByRole("radio", { name: /^settings\.instance\.wizard\.existing\.title/ })).not.toBeChecked();

    await act(async () => {
      await user.click(within(dialog).getByRole("radio", { name: /^settings\.instance\.wizard\.existing\.title/ }));
    });
    await act(async () => {
      await user.click(within(dialog).getByRole("button", { name: "settings.instance.wizard.submit" }));
    });
    expect(instance.createAccount).not.toHaveBeenCalled();
    expect(instance.save).toHaveBeenCalledWith({ preset: "lcean" });
    expect(resetMock).toHaveBeenCalledTimes(1);
    // The page that comes back after the reload is told what happened.
    expect(notice()).toMatchObject({ label: HOSTED_LABEL, kind: "hosted", email: null, created: false, verification: false });
    await savedAndReloaded();
  });

  it("lets a signed-in user back out of a switch without saving", async () => {
    const user = userEvent.setup();
    const instance = makeInstance({ config: hostedConfig });
    render(<InstancePicker instance={instance} signedIn />);

    await choose(user, "settings.instance.official");
    expect(instance.save).not.toHaveBeenCalled();
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "shared.action.cancel" }));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(instance.save).not.toHaveBeenCalled();
    expect(resetMock).not.toHaveBeenCalled();
    expect(notice()).toBeNull();
  });

  it("returns to the official cloud from a self-hosted server", async () => {
    const user = userEvent.setup();
    const instance = makeInstance({ config: customConfig });
    render(<InstancePicker instance={instance} />);

    expect(screen.getByText(SELF_HOSTED)).toBeTruthy();
    expect(screen.getByText("settings.instance.badge.selfHosted")).toBeTruthy();
    // The button names the server rather than just saying "self-hosted".
    expect(trigger().textContent).toBe(`${CUSTOM_LABEL}${withHost("insforge.self.example.com")}`);

    await choose(user, "settings.instance.official");
    expect(instance.save).toHaveBeenCalledWith({ baseUrl: OFFICIAL });
    await savedAndReloaded();
  });

  it("opens a form for a self-hosted server instead of switching, then saves what was entered", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    render(<InstancePicker instance={instance} />);

    await choose(user, "settings.instance.option.custom");
    // Nothing to switch to yet: the official cloud stays selected.
    expect(instance.save).not.toHaveBeenCalled();
    expect(trigger().textContent).toBe(`${OFFICIAL_LABEL}${withHost(OFFICIAL_HOST)}`);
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
    expect(screen.getByText("settings.instance.applied")).toBeInTheDocument();
    // The switch is remembered for the page that comes back after the reload,
    // signed in or not: that page asks about signing in to the new server.
    expect(notice()).toMatchObject({ label: "insforge.self.example.com", kind: "custom", email: null, created: false });
    await savedAndReloaded();
  });

  it("leaves no note when a signed-out reader only changes the key of the server they are on", async () => {
    const user = userEvent.setup();
    const instance = makeInstance({ config: customConfig });
    render(<InstancePicker instance={instance} />);

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.action.edit" }));
    });
    await act(async () => {
      await user.type(screen.getByLabelText("settings.instance.field.anonKey"), ANON_KEY);
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.action.save" }));
    });

    expect(instance.save).toHaveBeenCalledWith({ baseUrl: SELF_HOSTED, anonKey: ANON_KEY });
    expect(notice()).toBeNull();
    await savedAndReloaded();
  });

  it("closes the form without saving when cancelled", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    render(<InstancePicker instance={instance} />);

    await choose(user, "settings.instance.option.custom");
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "shared.action.cancel" }));
    });
    expect(screen.queryByLabelText("settings.instance.field.url")).toBeNull();
    expect(instance.save).not.toHaveBeenCalled();
  });

  it("probes the entered address and says whether it answered", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    render(<InstancePicker instance={instance} />);

    await choose(user, "settings.instance.option.custom");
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
  });

  it("opens an account on the server a signed-in user typed, then switches to it", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    render(<InstancePicker instance={instance} signedIn account={{ email: "ada@example.com", name: "Ada" }} />);

    await choose(user, "settings.instance.option.custom");
    await act(async () => {
      await user.type(screen.getByLabelText("settings.instance.field.url"), SELF_HOSTED);
      await user.type(screen.getByLabelText("settings.instance.field.anonKey"), ANON_KEY);
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.action.save" }));
    });

    // The wizard starts from the account being left: its email and name,
    // with a password of the user's own choosing.
    const dialog = screen.getByRole("dialog", { name: 'settings.instance.wizard.title:{"target":"insforge.self.example.com"}' });
    expect(within(dialog).getByLabelText("login.field.email").value).toBe("ada@example.com");
    expect(within(dialog).getByLabelText("login.field.name").value).toBe("Ada");
    expect(instance.save).not.toHaveBeenCalled();

    // A short password is refused here, before any request is made.
    await act(async () => {
      await user.type(within(dialog).getByLabelText("settings.instance.wizard.create.password"), "abc");
    });
    await act(async () => {
      await user.click(within(dialog).getByRole("button", { name: "settings.instance.wizard.create.submit" }));
    });
    expect(instance.createAccount).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe('login.password_hint:{"min":"8"}');

    await act(async () => {
      await user.type(within(dialog).getByLabelText("settings.instance.wizard.create.password"), "defghij");
    });
    await act(async () => {
      await user.click(within(dialog).getByRole("button", { name: "settings.instance.wizard.create.submit" }));
    });
    // The account is opened at the typed address with the key typed beside it.
    expect(instance.createAccount).toHaveBeenCalledWith(
      { baseUrl: SELF_HOSTED, anonKey: ANON_KEY },
      { email: "ada@example.com", password: "abcdefghij", name: "Ada" },
    );
    expect(instance.save).toHaveBeenCalledWith({ baseUrl: SELF_HOSTED, anonKey: ANON_KEY });
    expect(resetMock).toHaveBeenCalledTimes(1);
    expect(notice()).toMatchObject({
      label: "insforge.self.example.com", kind: "custom", email: "ada@example.com", created: true, verification: false,
    });
    // The password went to the server and nowhere else.
    expect(window.sessionStorage.getItem(NOTICE_KEY)).not.toContain("abcdefghij");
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

    await choose(user, "settings.instance.option.custom");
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

    await choose(user, "settings.instance.option.custom");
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

  it("says when the server was saved but the old session could not be cleared", () => {
    render(<InstancePicker instance={makeInstance({ config: { ...customConfig, configurationError: "instance_cleanup_failed" } })} />);
    expect(screen.getByText("settings.instance.error.cleanup")).toBeTruthy();
    expect(screen.queryByText("settings.instance.error.invalidConfig")).toBeNull();
  });

  it("shows an unreachable server as such", async () => {
    const instance = makeInstance({ config: hostedConfig });
    instance.test.mockResolvedValue({ reachable: false, status: null, error: "unreachable" });
    render(<InstancePicker instance={instance} signedIn />);
    await act(async () => {});
    expect(screen.getByText("settings.instance.health.unreachable")).toBeTruthy();
  });

  it("does not contact the server for someone who is not signed in", async () => {
    // Opening Settings on a machine used without an account must not reach
    // the cloud (upstream v1.5.56).
    const instance = makeInstance({ config: hostedConfig });
    render(<InstancePicker instance={instance} />);
    await act(async () => {});
    expect(instance.test).not.toHaveBeenCalled();
    expect(screen.queryByText("settings.instance.health.ok")).toBeNull();
    expect(screen.queryByText("settings.instance.health.unreachable")).toBeNull();
  });

  it("keeps the client where it is when the server refuses the new account", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    instance.createAccount.mockRejectedValue(new Error("email_taken"));
    render(<InstancePicker instance={instance} signedIn account={{ email: "ada@example.com", name: "Ada" }} />);

    await choose(user, HOSTED_LABEL);
    await act(async () => {
      await user.type(screen.getByLabelText("settings.instance.wizard.create.password"), "abcdefghij");
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.wizard.create.submit" }));
    });
    // By name: the page never handles the hosted instance's key.
    expect(instance.createAccount).toHaveBeenCalledWith(
      { preset: "lcean" },
      { email: "ada@example.com", password: "abcdefghij", name: "Ada" },
    );
    expect(screen.getByRole("alert").textContent).toBe(`settings.instance.wizard.error.emailTaken:{"target":"${HOSTED_LABEL}"}`);
    expect(instance.save).not.toHaveBeenCalled();
    expect(resetMock).not.toHaveBeenCalled();
    expect(window.location.reload).not.toHaveBeenCalled();
    expect(notice()).toBeNull();

    // The other road is right there in the same wizard.
    await act(async () => {
      await user.click(screen.getByRole("radio", { name: /^settings\.instance\.wizard\.existing\.title/ }));
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.wizard.submit" }));
    });
    expect(instance.save).toHaveBeenCalledWith({ preset: "lcean" });
    expect(notice()).toMatchObject({ created: false, email: null });
    await savedAndReloaded();
  });

  it("leaves no note when the save fails after the account was opened", async () => {
    const user = userEvent.setup();
    const instance = makeInstance();
    instance.save.mockRejectedValue(new Error("invalid_instance_url"));
    render(<InstancePicker instance={instance} signedIn account={{ email: "ada@example.com", name: "Ada" }} />);

    await choose(user, HOSTED_LABEL);
    await act(async () => {
      await user.type(screen.getByLabelText("settings.instance.wizard.create.password"), "abcdefghij");
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.wizard.create.submit" }));
    });
    // The account exists, but the client is still on the old server: saying
    // otherwise after a reload would send the user to the wrong place.
    expect(instance.createAccount).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert").textContent).toBe("settings.instance.error.url");
    expect(window.location.reload).not.toHaveBeenCalled();
    expect(notice()).toBeNull();
  });

  it("states the official cloud's limits instead of offering an account there", async () => {
    const user = userEvent.setup();
    const instance = makeInstance({ config: hostedConfig });
    render(<InstancePicker instance={instance} signedIn account={{ email: "ada@example.com", name: "Ada" }} />);

    await choose(user, "settings.instance.official");
    const dialog = screen.getByRole("dialog", { name: 'settings.instance.wizard.title:{"target":"settings.instance.official"}' });
    expect(dialog.textContent).toContain("settings.instance.wizard.officialNote");
    expect(within(dialog).queryAllByRole("radio")).toHaveLength(0);
    expect(within(dialog).queryByLabelText("login.field.email")).toBeNull();
    expect(dialog.textContent).toContain('settings.instance.wizard.signOutNote:{"current":"settings.instance.option.hosted"}');

    await act(async () => {
      await user.click(within(dialog).getByRole("button", { name: "settings.instance.wizard.submit" }));
    });
    expect(instance.createAccount).not.toHaveBeenCalled();
    expect(instance.save).toHaveBeenCalledWith({ baseUrl: OFFICIAL });
    expect(notice()).toMatchObject({ label: "settings.instance.official", kind: "official", created: false });
    await savedAndReloaded();
  });

  it("says what will happen to this device's usage, by the sync setting", async () => {
    const user = userEvent.setup();
    const on = render(<InstancePicker instance={makeInstance()} signedIn syncOn />);
    await choose(user, HOSTED_LABEL);
    expect(screen.getByRole("dialog").textContent)
      .toContain('settings.instance.wizard.syncNoteOn:{"label":"settings.account.cloudSync"}');
    on.unmount();

    render(<InstancePicker instance={makeInstance()} signedIn syncOn={false} />);
    await choose(user, HOSTED_LABEL);
    expect(screen.getByRole("dialog").textContent)
      .toContain('settings.instance.wizard.syncNoteOff:{"label":"settings.account.cloudSync"}');
  });

  it("shows the note left by a switch until it is dismissed or the user signs in", async () => {
    const user = userEvent.setup();
    sessionStorage.setItem(NOTICE_KEY, JSON.stringify({
      label: HOSTED_LABEL, kind: "hosted", email: "ada@example.com", created: true, verification: false, at: Date.now(),
    }));

    const view = render(
      <MemoryRouter>
        <LoginModalProvider>
          <NoticeHarness />
        </LoginModalProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText(`settings.instance.switched.title:{"target":"${HOSTED_LABEL}"}`)).toBeTruthy();
    expect(screen.getByText('settings.instance.switched.created:{"email":"ada@example.com"}')).toBeTruthy();

    // Sign in starts the dialog with the address of the new account.
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.account.signIn" }));
    });
    expect(JSON.parse(screen.getByTestId("request").textContent)).toEqual({
      email: "ada@example.com",
      subtitle: `settings.instance.switched.loginSubtitle:{"target":"${HOSTED_LABEL}"}`,
    });

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.instance.switched.dismiss" }));
    });
    expect(screen.queryByText(/settings\.instance\.switched\.title/)).toBeNull();
    expect(notice()).toBeNull();
    view.unmount();

    // A note that waited for a verification, and one for an untouched switch.
    for (const [seed, text] of [
      [{ created: true, verification: true }, 'settings.instance.switched.verify:{"email":"ada@example.com"}'],
      [{ created: false }, 'settings.instance.switched.body:{"email":"ada@example.com"}'],
    ]) {
      sessionStorage.setItem(NOTICE_KEY, JSON.stringify({ label: HOSTED_LABEL, kind: "hosted", email: "ada@example.com", at: Date.now(), ...seed }));
      const each = render(<InstancePicker instance={makeInstance()} />);
      expect(screen.getByText(text)).toBeTruthy();
      each.unmount();
    }

    // The old session is still active until the reload. It hides the note —
    // the picker is saying that it is reloading — but leaves it in place.
    sessionStorage.setItem(NOTICE_KEY, JSON.stringify({ label: HOSTED_LABEL, kind: "hosted", created: false, at: Date.now() }));
    render(<InstancePicker instance={makeInstance()} signedIn />);
    expect(screen.queryByText(/settings\.instance\.switched\.title/)).toBeNull();
    expect(notice()).toMatchObject({ created: false });
  });

  it("drops a note left by the page before once the user is signed in", () => {
    // After the reload the note is older than the page. Being signed in then
    // is what it asked for, so it goes — the card remounts signed in rather
    // than switching, which a "was signed out, now is not" rule would miss.
    // An hour older, so that a slow run of this file cannot catch up with it.
    sessionStorage.setItem(NOTICE_KEY, JSON.stringify({ label: HOSTED_LABEL, kind: "hosted", created: true, at: Date.now() - 60 * 60 * 1000 }));
    render(<InstancePicker instance={makeInstance()} signedIn />);
    expect(screen.queryByText(/settings\.instance\.switched/)).toBeNull();
    expect(notice()).toBeNull();
  });
});
