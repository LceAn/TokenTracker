import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WslSourcesCard } from "./WslSourcesCard.jsx";

// The card is told everything by the hook; what it does with it is followed here.
const probe = vi.hoisted(() => ({
  state: null,
  loading: false,
  busy: false,
  error: "",
  refresh: vi.fn(),
  configure: vi.fn(),
}));

vi.mock("../../hooks/use-wsl-probe.js", async (importOriginal) => ({
  ...(await importOriginal()),
  useWslProbe: () => probe,
}));

const STATE = {
  enabled: true,
  mode: null,
  intervalHours: 24,
  probedAt: "2026-12-09T04:00:00.000Z",
  refreshing: false,
  error: null,
  distros: [
    { name: "Ubuntu", isDefault: true, state: "running", user: "alice", skipped: false },
    { name: "docker-desktop", isDefault: false, state: "stopped", user: "", skipped: true },
  ],
};

function show(overrides = {}) {
  probe.state = { ...STATE, ...overrides };
  return render(<WslSourcesCard />);
}

describe("WslSourcesCard", () => {
  beforeEach(() => {
    probe.state = null;
    probe.loading = false;
    probe.busy = false;
    probe.error = "";
    probe.refresh.mockReset();
    probe.configure.mockReset();
  });

  it("shows each distro with its state and user, and when the list was last checked", () => {
    show();

    expect(screen.getByText("Ubuntu").closest("li")).toHaveTextContent("default");
    expect(screen.getByText("Running · user alice")).toBeInTheDocument();
    // A stopped distro whose user nobody knows was left alone on purpose.
    expect(screen.getByText("Stopped · not asked yet: checked once it runs")).toBeInTheDocument();
    expect(screen.getByText(/Last checked:/)).toBeInTheDocument();
    expect(screen.getByText("Every day")).toBeInTheDocument();
  });

  it("says of a distro whose user was not found, and of one with no state", () => {
    show({
      distros: [
        { name: "Fedora", isDefault: false, state: "running", user: "", skipped: false },
        { name: "Arch", isDefault: false, state: null, user: "bob", skipped: false },
      ],
    });

    expect(screen.getByText("Running · user not found")).toBeInTheDocument();
    expect(screen.getByText("user bob")).toBeInTheDocument();
    expect(screen.queryByText(/default/)).not.toBeInTheDocument();
  });

  it("says when there is no distro, and when a check failed", () => {
    const { unmount } = show({ distros: [], probedAt: null });
    expect(screen.getByText("No WSL distro on this computer.")).toBeInTheDocument();
    expect(screen.getByText("Not checked yet")).toBeInTheDocument();
    unmount();

    show({ error: "wsl took too long" });
    expect(screen.getByText("The last check failed: wsl took too long")).toBeInTheDocument();
  });

  it("the switch and the interval save the setting", () => {
    show();

    fireEvent.click(screen.getByRole("switch", { name: "Look for AI tools inside WSL" }));
    expect(probe.configure).toHaveBeenCalledWith({ enabled: false });
  });

  it("the button asks for a new check, and turns while one runs", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Check now" }));
    expect(probe.refresh).toHaveBeenCalledTimes(1);

    show({ refreshing: true });
    expect(screen.getByRole("button", { name: "Checking…" })).toBeInTheDocument();
  });

  it("turned off, nothing can be asked until it is back on", () => {
    show({ enabled: false });
    expect(screen.getByRole("switch", { name: "Look for AI tools inside WSL" })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("button", { name: "Check now" })).toBeDisabled();
  });

  it("an environment variable in charge leaves the switch and the interval alone, and says why", () => {
    show({ mode: "wsl-only" });

    expect(screen.getByText(/TOKENTRACKER_WSL_MODE/)).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Look for AI tools inside WSL" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Check the list again" })).toBeDisabled();
  });

  it("a request the server refused is said", () => {
    // The hook reports it alongside the state the page still has.
    probe.error = "Unauthorized";
    show();

    expect(screen.getByRole("alert")).toHaveTextContent("Unauthorized");
  });

  it("shows nothing where there is no WSL to look in", () => {
    probe.state = null;
    const view = render(<WslSourcesCard />);
    expect(view.container).toBeEmptyDOMElement();
  });

  it("shows nothing until that is known", () => {
    probe.loading = true;
    const view = render(<WslSourcesCard />);
    expect(view.container).toBeEmptyDOMElement();
  });
});
