import { describe, expect, it } from "vitest";
import { fitScale, PREVIEW_MAX_WIDTH } from "./share-preview-scale";

describe("how small a share card is drawn for its preview", () => {
  it("is never wider than the width set aside for a preview", () => {
    // A room wider than the card needs: the card is drawn at the most it is
    // drawn at, to a thousandth, so that it does not spill by a fraction of a pixel.
    expect(fitScale({ width: 4000, height: 4000, cardWidth: 1080, cardHeight: 1865 })).toBe(0.407);
    expect(0.407 * 1080).toBeLessThanOrEqual(PREVIEW_MAX_WIDTH);
  });

  it("is as tall as a short room lets, so that the card is seen whole", () => {
    // 440 wide would be 759 tall, more than the room has.
    const scale = fitScale({ width: 700, height: 560, cardWidth: 1080, cardHeight: 1865 });
    expect(scale).toBeCloseTo(0.3, 5);
    expect(scale * 1080).toBeLessThanOrEqual(700);
    expect(scale * 1865).toBeLessThanOrEqual(560);
  });

  it("is as wide as a narrow room lets", () => {
    const scale = fitScale({ width: 196, height: 800, cardWidth: 1080, cardHeight: 1865 });
    expect(scale).toBeCloseTo(0.181, 5);
    expect(scale * 1080).toBeLessThanOrEqual(196);
  });

  it("follows the card: the two looks are not the same size", () => {
    // The broadsheet is the wider card: there it is the width set aside that limits.
    expect(fitScale({ width: 700, height: 700, cardWidth: 1200, cardHeight: 1630 })).toBe(0.366);
    expect(fitScale({ width: 700, height: 900, cardWidth: 1200, cardHeight: 1630 })).toBe(0.366);
    expect(fitScale({ width: 700, height: 700, cardWidth: 1080, cardHeight: 1865 })).toBeCloseTo(0.375, 5);
  });

  it("is not limited by a room that is not laid out yet", () => {
    expect(fitScale({ width: 0, height: 0, cardWidth: 1080, cardHeight: 1865 })).toBe(0.407);
    expect(fitScale({ width: 300, height: 0, cardWidth: 1080, cardHeight: 1865 })).toBeCloseTo(0.277, 5);
  });

  it("draws the card as it is when there is nothing to go by", () => {
    expect(fitScale({ width: 0, height: 0, cardWidth: 0, cardHeight: 0 })).toBe(1);
    expect(fitScale({ width: 0, height: 0, cardWidth: Number.NaN, cardHeight: 10 })).toBe(1);
  });
});
