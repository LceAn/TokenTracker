import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DeviceUsageCard } from "./DeviceUsageCard";
import { formatTokenCount } from "../../../lib/token-format.js";

const devices = [
  { id: "d1", device_name: "MacBook Pro", platform: "darwin", total_tokens: 600 },
  { id: "d2", device_name: "Mac mini", platform: "darwin", total_tokens: 400 },
];

describe("DeviceUsageCard", () => {
  it("shows each device with its token count and share of total", () => {
    const { container } = render(
      <DeviceUsageCard devices={devices} selectedDeviceId="" onSelectDevice={() => {}} />,
    );
    expect(screen.getByText("MacBook Pro")).toBeTruthy();
    // Token count is the primary metric, percentage share the secondary; they
    // render together (e.g. "600 · 60.0%"), so assert against concatenated text.
    const text = container.textContent || "";
    expect(text).toContain("600");
    expect(text).toContain("60.0%");
    expect(text).toContain("400");
    expect(text).toContain("40.0%");
  });

  it("marks the current device without exposing its machine id", () => {
    render(
      <DeviceUsageCard
        devices={devices}
        currentDeviceId="d1"
        selectedDeviceId=""
        onSelectDevice={() => {}}
      />,
    );
    expect(screen.getByText("This device")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filter by device: MacBook Pro (This device)" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filter by device: Mac mini" })).toBeTruthy();
    expect(screen.queryByText("d1")).toBeNull();
  });

  it("selects a device on click and clears it when re-clicked", async () => {
    const onSelectDevice = vi.fn();
    const { rerender } = render(
      <DeviceUsageCard devices={devices} selectedDeviceId="" onSelectDevice={onSelectDevice} />,
    );
    await userEvent.click(screen.getByText("MacBook Pro"));
    expect(onSelectDevice).toHaveBeenCalledWith("d1");

    rerender(<DeviceUsageCard devices={devices} selectedDeviceId="d1" onSelectDevice={onSelectDevice} />);
    await userEvent.click(screen.getByText("MacBook Pro"));
    expect(onSelectDevice).toHaveBeenLastCalledWith("");
  });

  it("renders the cleaned-up label for an auto-named device", () => {
    render(
      <DeviceUsageCard
        devices={[{ id: "d9", device_name: "Token Tracker (dashboard) #32fda7ee", platform: "MacIntel", total_tokens: 10 }]}
        selectedDeviceId=""
        onSelectDevice={() => {}}
      />,
    );
    expect(screen.getByText("Mac · 32fda7ee")).toBeTruthy();
  });

  it("does not show a rename affordance without an onRenameDevice handler", () => {
    render(<DeviceUsageCard devices={devices} selectedDeviceId="" onSelectDevice={() => {}} />);
    expect(screen.queryByLabelText("Rename device")).toBeNull();
  });

  it("renames a device through inline edit and exits edit mode on success", async () => {
    const onRenameDevice = vi.fn().mockResolvedValue({ ok: true });
    render(
      <DeviceUsageCard devices={devices} selectedDeviceId="" onSelectDevice={() => {}} onRenameDevice={onRenameDevice} />,
    );
    await userEvent.click(screen.getAllByLabelText("Rename device")[0]);
    const input = screen.getByPlaceholderText("Device name");
    await userEvent.clear(input);
    await userEvent.type(input, "Work laptop");
    await userEvent.click(screen.getByLabelText("Save name"));
    expect(onRenameDevice).toHaveBeenCalledWith("d1", "Work laptop");
  });

  it("keeps edit mode and surfaces an error when rename fails", async () => {
    const onRenameDevice = vi.fn().mockRejectedValue(new Error("HTTP 409"));
    render(
      <DeviceUsageCard devices={devices} selectedDeviceId="" onSelectDevice={() => {}} onRenameDevice={onRenameDevice} />,
    );
    await userEvent.click(screen.getAllByLabelText("Rename device")[0]);
    await userEvent.type(screen.getByPlaceholderText("Device name"), "Dup");
    await userEvent.click(screen.getByLabelText("Save name"));
    expect(await screen.findByText(/Couldn't rename/i)).toBeTruthy();
    expect(screen.getByPlaceholderText("Device name")).toBeTruthy();
  });

  it("hides devices with zero usage in the selected range", () => {
    render(
      <DeviceUsageCard
        devices={[...devices, { id: "d3", device_name: "Ghost Mac", platform: "darwin", total_tokens: 0 }]}
        selectedDeviceId=""
        onSelectDevice={() => {}}
      />,
    );
    expect(screen.queryByText("Ghost Mac")).toBeNull();
    expect(screen.getByText("MacBook Pro")).toBeTruthy();
  });

  it("lists account-level sources as non-clickable rows inside the shared denominator", async () => {
    const onSelectDevice = vi.fn();
    const { container } = render(
      <DeviceUsageCard
        devices={devices}
        accountSources={[{ source: "cursor", total_tokens: 1000 }]}
        selectedDeviceId=""
        onSelectDevice={onSelectDevice}
      />,
    );
    const row = screen.getByText("Cursor");
    // Denominator = 600 + 400 devices + 1000 account = 2000 -> 30% / 20% / 50%.
    const text = container.textContent || "";
    expect(text).toContain("30.0%");
    expect(text).toContain("20.0%");
    expect(text).toContain("50.0%");
    // Account-level usage has no device to filter by — clicking must not select.
    await userEvent.click(row);
    expect(onSelectDevice).not.toHaveBeenCalled();
  });

  it("uses the official AnythingLLM name and provider icon", () => {
    const { container } = render(
      <DeviceUsageCard
        devices={[]}
        accountSources={[{ source: "anythingllm", total_tokens: 1000 }]}
        selectedDeviceId=""
        onSelectDevice={() => {}}
      />,
    );

    expect(screen.getByText("AnythingLLM")).toBeTruthy();
    expect(container.querySelector('img[src="/brand-logos/anythingllm.svg"]')).not.toBeNull();
  });

  // How the card is put on the page in the tests about merging. The element
  // is returned from a block, so that no code of the test is read as page
  // text after it.
  function element(props) {
    return (
      <DeviceUsageCard devices={devices} selectedDeviceId="" onSelectDevice={() => {}} {...props} />
    );
  }
  const mount = (props) => render(element(props));

  it("offers no merge without a handler, or while there is a single device", () => {
    const { rerender } = mount();
    expect(screen.queryByLabelText("Merge into another device")).toBeNull();
    rerender(element({ devices: devices.slice(0, 1), onMergeDevice: () => {} }));
    expect(screen.queryByLabelText("Merge into another device")).toBeNull();
    rerender(element({ onMergeDevice: () => {} }));
    expect(screen.getAllByLabelText("Merge into another device")).toHaveLength(2);
  });

  it("shows what a merge would do, keeping the device this dashboard runs on, and merges only from its button", async () => {
    const plan = { ok: true, preview: true, source_tokens: 12645035285, duplicate_tokens: 12645035285, added_tokens: 0, target_tokens: 19833361502 };
    const onMergeDevice = vi.fn(async (sourceId, targetId, { preview }) => (preview ? plan : { ok: true, preview: false }));
    mount({ currentDeviceId: "d1", onMergeDevice });
    // The second row is Mac mini; the record that remains is this device.
    await userEvent.click(screen.getAllByLabelText("Merge into another device")[1]);
    expect(await screen.findByText("All-time usage on this device")).toBeTruthy();
    expect(onMergeDevice).toHaveBeenCalledWith("d2", "d1", { preview: true });
    const text = document.body.textContent || "";
    expect(text).toContain(formatTokenCount(12645035285));
    expect(text).toContain(`After the merge, MacBook Pro holds ${formatTokenCount(19833361502)}.`);
    // A look is all that was asked for so far: the button is what merges.
    expect(onMergeDevice).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Merge" }));
    await waitFor(() => expect(onMergeDevice).toHaveBeenCalledTimes(2));
    expect(onMergeDevice).toHaveBeenLastCalledWith("d2", "d1", { preview: false });
    // Merged, the row is a row again.
    await waitFor(() => expect(screen.queryByText("All-time usage on this device")).toBeNull());
    expect(screen.getByRole("button", { name: "Filter by device: Mac mini" })).toBeTruthy();
  });

  it("keeps the device with the most usage when this dashboard's own is not known", async () => {
    const plan = { ok: true, preview: true, source_tokens: 100, duplicate_tokens: 100, added_tokens: 0, target_tokens: 400 };
    const onMergeDevice = vi.fn(async () => plan);
    mount({ onMergeDevice });
    // MacBook Pro has more than Mac mini, so of the two it is Mac mini that remains.
    await userEvent.click(screen.getAllByLabelText("Merge into another device")[0]);
    expect(await screen.findByText("All-time usage on this device")).toBeTruthy();
    expect(onMergeDevice).toHaveBeenCalledWith("d1", "d2", { preview: true });
    expect(document.body.textContent || "").toContain(`After the merge, Mac mini holds ${formatTokenCount(400)}.`);
  });

  it("keeps the merge open and says so when the server does not answer it", async () => {
    const onMergeDevice = vi.fn(async () => { throw new Error("HTTP 404"); });
    mount({ onMergeDevice });
    await userEvent.click(screen.getAllByLabelText("Merge into another device")[0]);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText(/The merge did not go through/)).toBeTruthy();
    // Without knowing what it would do, the merge cannot be asked for.
    expect(screen.getByRole("button", { name: "Merge" }).hasAttribute("disabled")).toBe(true);
    expect(onMergeDevice).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Filter by device: MacBook Pro" })).toBeTruthy();
  });
});
