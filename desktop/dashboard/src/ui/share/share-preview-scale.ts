// The room a share card's preview has, and how small the card is drawn so
// that all of it is seen there: never wider than this, and as tall as the
// room lets, so that a short window does not cut the card and make the
// preview scroll.
export const PREVIEW_MAX_WIDTH = 440;

export function fitScale({
  width,
  height,
  cardWidth,
  cardHeight,
  maxWidth = PREVIEW_MAX_WIDTH,
}: {
  width: number;
  height: number;
  cardWidth: number;
  cardHeight: number;
  maxWidth?: number;
}): number {
  const safe = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);
  const w = safe(cardWidth);
  const h = safe(cardHeight);
  if (w === 0) return 1;
  const byWidth = safe(width) > 0 ? safe(width) / w : Infinity;
  // A room not laid out yet has no height: it is no limit.
  const byHeight = safe(height) > 0 && h > 0 ? safe(height) / h : Infinity;
  const scale = Math.min(byWidth, byHeight, safe(maxWidth) > 0 ? safe(maxWidth) / w : Infinity);
  if (!Number.isFinite(scale) || scale <= 0) return 1;
  return Math.floor(scale * 1000) / 1000;
}
