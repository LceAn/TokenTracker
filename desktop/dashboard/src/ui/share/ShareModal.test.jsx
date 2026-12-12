import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ShareModal } from "./ShareModal";

const world = vi.hoisted(() => ({
  blob: new Blob(["png"], { type: "image/png" }),
  copyImage: vi.fn(async () => true),
  capture: null,
  saved: vi.fn(() => true),
}));
vi.mock("../../lib/safe-browser", () => ({ safeWriteClipboardImage: (...args) => world.copyImage(...args) }));
vi.mock("./capture-share-card", () => ({
  captureShareCard: (...args) => world.capture(...args),
  downloadBlobAsFile: (...args) => world.saved(...args),
  blobToPngDataUrl: vi.fn(async () => "data:image/png;base64,cG5n"),
}));
vi.mock("./native-save", () => ({
  saveShareImageToDownloads: vi.fn(async () => ({ ok: true })),
  copyShareImageToClipboard: vi.fn(async () => ({ ok: true })),
}));
vi.mock("../../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: () => null }));

const data = {
  handle: "Dana",
  startDate: "2026-01-01",
  activeDays: 12,
  totalTokens: 123456,
  totalCost: 12.5,
  period: "total",
  periodFrom: null,
  periodTo: null,
  topModels: [{ id: "m", name: "glm-5.4", tokens: 100000, percent: "81.0" }],
  rank: 3,
  heatmapWeeks: [],
  heatmapTotalDays: 0,
  heatmapActiveDays: 0,
  capturedAt: "2026-12-13T00:00:00.000Z",
  currency: "USD",
  exchangeRate: 1,
};

describe("the share dialog", () => {
  it("measures its room when it opens, a dialog mounted closed having none", () => {
    // A room of 700 by 600: the card is 440 wide and 759 tall at its widest, which does not fit.
    const height = Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 600 });
    const width = Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 700 });
    try {
      const { container, rerender } = render(<ShareModal open={false} onClose={() => {}} data={data} twitterText="" />);
      expect(container.querySelector("[data-share-preview]")).toBeNull();
      rerender(<ShareModal open onClose={() => {}} data={data} twitterText="" />);
      expect(container.querySelector("[data-share-preview]").style.width).toBe("346.68px");
    } finally {
      delete HTMLElement.prototype.clientHeight;
      delete HTMLElement.prototype.clientWidth;
    }
  });

  it("draws the card for saving at its full size, and says how big that is", () => {
    const { container } = render(<ShareModal open onClose={() => {}} data={data} twitterText="" />);
    // The card that is saved is never scaled; only what is seen is.
    const saved = container.querySelector('[data-share-card="true"]').parentElement;
    expect(saved.style.width).toBe("1080px");
    expect(saved.style.height).toBe("1865px");
    expect(screen.getByText("1080 × 1865 · PNG")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Card preview" })).toBeInTheDocument();
  });

  it("changes the card when another look is chosen", () => {
    const { container } = render(<ShareModal open onClose={() => {}} data={data} twitterText="" />);
    const neon = screen.getByRole("button", { name: "Neon" });
    const broadsheet = screen.getByRole("button", { name: "Broadsheet" });
    expect(neon).toHaveAttribute("aria-pressed", "true");
    expect(broadsheet).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(broadsheet);
    expect(broadsheet).toHaveAttribute("aria-pressed", "true");
    expect(container.querySelector('[data-share-card="true"]').parentElement.style.width).toBe("1200px");
    expect(screen.getByText("1200 × 1630 · PNG")).toBeInTheDocument();
  });

  it("puts the name typed on the card", () => {
    const { container } = render(<ShareModal open onClose={() => {}} data={data} twitterText="" />);
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "Ada" } });
    const cards = [...container.querySelectorAll('[data-share-card="true"]')];
    expect(cards.length).toBeGreaterThan(1);
    for (const card of cards) expect(card).toHaveTextContent("Ada");
  });

  it("copies what it saved, and says so", async () => {
    world.capture = vi.fn(async () => world.blob);
    world.copyImage.mockClear();
    render(<ShareModal open onClose={() => {}} data={data} twitterText="" />);
    fireEvent.click(screen.getByRole("button", { name: /Copy image/ }));
    await waitFor(() => expect(world.copyImage).toHaveBeenCalledWith(world.blob));
    expect(await screen.findByText("Image copied to clipboard")).toBeInTheDocument();
  });

  it("says so when the card could not be made", async () => {
    world.capture = vi.fn(async () => null);
    world.copyImage.mockClear();
    render(<ShareModal open onClose={() => {}} data={data} twitterText="" />);
    fireEvent.click(screen.getByRole("button", { name: /Download/ }));
    expect(await screen.findByText("Couldn't generate image")).toBeInTheDocument();
    expect(world.copyImage).not.toHaveBeenCalled();
  });

  it("draws nothing while closed", () => {
    const { container } = render(<ShareModal open={false} onClose={() => {}} data={data} twitterText="" />);
    expect(container).toBeEmptyDOMElement();
  });
});
