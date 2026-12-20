// This fork: the achievements wall as a picture to share. Drawn here on a
// canvas, in the colours of the theme the page wears, and handed to the page
// as a PNG to save or copy. No server is asked for it: the badge art is this
// site's own, under /achievements, and every other mark is drawn.
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { copy, getCopyLocale } from "../../../lib/copy";
import { siteHost } from "../../../lib/config";
import { previewOf } from "../../../lib/theme/tokens";
import { DEFAULT_PREVIEW } from "../../../content/themes/built-ins.js";
import { BADGE_BY_ID, BADGE_CATALOG, badgeCopyKey, sortBadges } from "../badge-catalog";
import { LOCKED_PALETTE, TIER_PALETTE, TIER_ORDER, tierName } from "../tier-palette";

export const POSTER_WIDTH = 1200;
export const POSTER_HEIGHT = 675;
export const POSTER_RATIO = 2;
export const POSTER_MAX_BADGES = 16;

const MARGIN = 64;
// The wall stands between these two lines; the picture's foot is below.
const WALL_TOP = 250;
const WALL_BOTTOM = 600;
const FOOTER_Y = POSTER_HEIGHT - 44;
const BOLT_SRC = "/token-tracker-bolt.svg";
const SANS_FALLBACK = '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

/** The six colours of the theme in use, as the picture reads them. */
export function posterColours(theme, mode) {
  const dark = mode === "dark";
  const source = theme ? previewOf(theme)[dark ? "dark" : "light"] : DEFAULT_PREVIEW[dark ? "dark" : "light"];
  return { accent: source.accent, bg: source.bg, surface: source.surface, text: source.text, muted: source.muted };
}

function posterDate(date) {
  if (date) return date;
  try {
    return new Date().toLocaleDateString(getCopyLocale() || undefined, { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

// An empty string is a site known to be none — the app with no account on any
// instance — and is kept; only a site not given at all is looked up.
function posterSite(site) {
  if (site !== undefined && site !== null) return site;
  try {
    return siteHost();
  } catch {
    return "";
  }
}

/** What the picture is to say of what was earned: the badges held, best first, and in the theme's colours. */
export function buildAchievementsPoster({ achievements, total, name, site, theme, mode, date }) {
  const earned = (achievements || []).filter((badge) => (badge?.tier || 0) >= 1 && BADGE_BY_ID.has(badge.id));
  const badges = sortBadges(earned)
    .slice(0, POSTER_MAX_BADGES)
    .map((badge) => ({ id: badge.id, tier: Math.min(badge.tier, 4) }));
  return {
    name: typeof name === "string" ? name.trim() : "",
    site: posterSite(site),
    badges,
    total: total || BADGE_CATALOG.length,
    colours: posterColours(theme, mode),
    date: posterDate(date),
  };
}

/** The line over the wall: whose achievements, or nobody's when no name is given. */
export function posterHeading(data) {
  return data.name ? copy("achievements.share.heading", { name: data.name }) : copy("achievements.share.heading_anon");
}

/**
 * Where each badge stands. Six or fewer make one row of larger coins; more
 * make two rows, filled evenly and each centred on the page. Every row stays
 * inside the margins, whatever the count.
 */
export function posterLayout(count) {
  const badges = Math.max(1, Math.min(POSTER_MAX_BADGES, Math.trunc(count) || 1));
  const one = badges <= 6;
  const coin = one ? 132 : 108;
  const cell = one ? 152 : 125;
  const gap = one ? 20 : 10;
  const ring = coin >= 120 ? 5 : 4;
  const rowCount = one ? 1 : 2;
  const perRow = Math.ceil(badges / rowCount);
  const cellHeight = coin + 54;
  const rowGap = 22;
  const blockHeight = rowCount * cellHeight + (rowCount - 1) * rowGap;
  const top = WALL_TOP + (WALL_BOTTOM - WALL_TOP - blockHeight) / 2;
  const rows = [];
  let left = badges;
  for (let row = 0; row < rowCount; row += 1) {
    const here = Math.min(left, perRow);
    left -= here;
    const width = here * cell + (here - 1) * gap;
    rows.push({ x: (POSTER_WIDTH - width) / 2, y: top + row * (cellHeight + rowGap), count: here });
  }
  return { rows, coin, cell, gap, ring };
}

function sansFamily() {
  if (typeof document === "undefined") return SANS_FALLBACK;
  try {
    const worn = getComputedStyle(document.body).fontFamily;
    return worn && worn !== "inherit" ? `${worn}, ${SANS_FALLBACK}` : SANS_FALLBACK;
  } catch {
    return SANS_FALLBACK;
  }
}

/** A colour as the theme writes it, with less of it. One written another way is given back as it is. */
function withAlpha(colour, alpha) {
  const match = /^#([0-9a-f]{6})$/i.exec(String(colour || "").trim());
  if (!match) return colour;
  const value = parseInt(match[1], 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

function roundedPath(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

/** A picture over a box, as `object-cover` puts it: filling the box, cut evenly. */
function drawCover(ctx, image, x, y, width, height) {
  const imageWidth = image.naturalWidth || image.width || width;
  const imageHeight = image.naturalHeight || image.height || height;
  const scale = Math.max(width / imageWidth, height / imageHeight);
  const sourceWidth = width / scale;
  const sourceHeight = height / scale;
  ctx.drawImage(
    image,
    (imageWidth - sourceWidth) / 2,
    (imageHeight - sourceHeight) / 2,
    sourceWidth,
    sourceHeight,
    x,
    y,
    width,
    height,
  );
}

/**
 * One line of text, made to fit the width given: smaller first, then cut with
 * an ellipsis, and never smaller than `min` times its size. Returns where the
 * line ends.
 */
function write(ctx, value, x, y, width, size, family, style = {}) {
  const weight = style.weight ?? 500;
  const colour = style.colour;
  const align = style.align ?? "left";
  const min = style.min ?? 0;
  ctx.font = `${weight} ${size}px ${family}`;
  let line = String(value);
  let length = ctx.measureText(line).width;
  if (length > width) {
    const scale = Math.max(min, width / length);
    ctx.font = `${weight} ${Math.round(size * scale * 10) / 10}px ${family}`;
    if (scale === min) {
      const letters = Array.from(line);
      while (letters.length > 1 && ctx.measureText(`${letters.join("")}…`).width > width) letters.pop();
      line = `${letters.join("")}…`;
    }
    length = ctx.measureText(line).width;
  }
  ctx.textAlign = align;
  ctx.textBaseline = style.baseline ?? "middle";
  ctx.fillStyle = colour;
  ctx.fillText(line, x, y);
  if (align === "right") return x - length;
  return align === "center" ? x + length / 2 : x + length;
}

/**
 * The picture, on a context already scaled by POSTER_RATIO. `art` holds what
 * was loaded: the bolt under "bolt", each badge's picture under its id, and
 * the glyph of one without art under its id and ":glyph".
 */
export function drawAchievementsPoster(ctx, data, art) {
  const colours = data.colours;
  const sans = sansFamily();
  ctx.setTransform(POSTER_RATIO, 0, 0, POSTER_RATIO, 0, 0);
  // The page, and a breath of the accent behind the head.
  ctx.fillStyle = colours.bg;
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);
  const glow = ctx.createRadialGradient(POSTER_WIDTH - 160, -80, 0, POSTER_WIDTH - 160, -80, 560);
  glow.addColorStop(0, withAlpha(colours.accent, 0.18));
  glow.addColorStop(1, withAlpha(colours.accent, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, POSTER_WIDTH, 420);

  // The head: the app's mark and its edition, and the site the badges were
  // earned on. The bolt is white, as it is drawn for dark artwork: it sits on
  // a tile of the accent, so it reads on a light page too.
  const headY = 56;
  let x = MARGIN;
  if (art.get("bolt")) {
    roundedPath(ctx, x, headY - 17, 34, 34, 10);
    ctx.fillStyle = colours.accent;
    ctx.fill();
    drawCover(ctx, art.get("bolt"), x + 6, headY - 11, 22, 22);
    x += 46;
  }
  x = write(ctx, copy("shared.app_name"), x, headY, 320, 21, sans, { weight: 650, colour: colours.text }) + 14;
  const edition = copy("nav.brand.edition");
  ctx.font = `600 12px ${sans}`;
  const editionWidth = ctx.measureText(edition).width + 18;
  roundedPath(ctx, x, headY - 11, editionWidth, 22, 11);
  ctx.fillStyle = withAlpha(colours.accent, 0.14);
  ctx.fill();
  write(ctx, edition, x + 9, headY, editionWidth, 12, sans, { weight: 600, colour: colours.accent, min: 1 });
  if (data.site) {
    write(ctx, data.site, POSTER_WIDTH - MARGIN, headY, 440, 17, MONO, { colour: colours.muted, align: "right" });
  }

  // The title, and at its right end how many of them are held.
  const titleY = 168;
  const held = String(data.badges.length);
  const rest = ` / ${data.total}`;
  ctx.font = `600 78px ${MONO}`;
  const heldWidth = ctx.measureText(held).width;
  ctx.font = `500 30px ${MONO}`;
  const restWidth = ctx.measureText(rest).width;
  const heldX = write(
    ctx,
    held,
    POSTER_WIDTH - MARGIN - heldWidth - restWidth,
    titleY,
    heldWidth + 1,
    78,
    MONO,
    { weight: 600, colour: colours.accent, baseline: "alphabetic" },
  );
  write(ctx, rest, heldX, titleY, restWidth + 1, 30, MONO, { colour: colours.muted, baseline: "alphabetic" });
  write(ctx, posterHeading(data), MARGIN, titleY, heldX - MARGIN - 40, 46, sans, {
    weight: 650,
    colour: colours.text,
    baseline: "alphabetic",
    min: 0.7,
  });

  // The wall: each coin as the page draws it, the metal of its tier around the
  // art, its name under it and the tier's name under that.
  const layout = posterLayout(data.badges.length);
  let index = 0;
  for (const row of layout.rows) {
    for (let i = 0; i < row.count; i += 1) {
      const badge = data.badges[index];
      index += 1;
      const tier = tierName(badge.tier);
      const palette = (tier && TIER_PALETTE[tier]) || LOCKED_PALETTE;
      const centre = row.x + i * (layout.cell + layout.gap) + layout.cell / 2;
      const middle = row.y + layout.coin / 2;
      const radius = layout.coin / 2;
      const ring = ctx.createLinearGradient(centre - radius, middle - radius, centre + radius, middle + radius);
      ring.addColorStop(0, palette.rim[0]);
      ring.addColorStop(0.42, palette.ring);
      ring.addColorStop(1, palette.rim[1]);
      ctx.beginPath();
      ctx.arc(centre, middle, radius, 0, Math.PI * 2);
      ctx.fillStyle = ring;
      ctx.fill();
      const face = radius - layout.ring;
      ctx.save();
      ctx.beginPath();
      ctx.arc(centre, middle, face, 0, Math.PI * 2);
      ctx.clip();
      const picture = art.get(badge.id);
      if (picture) {
        drawCover(ctx, picture, centre - face, middle - face, face * 2, face * 2);
      } else {
        // No art of its own, or none came: the metal alone, and the glyph the
        // wall shows in its place.
        const metal = ctx.createLinearGradient(centre + face * 0.58, middle - face, centre - face * 0.58, middle + face);
        metal.addColorStop(0, palette.face[0]);
        metal.addColorStop(1, palette.face[1]);
        ctx.fillStyle = metal;
        ctx.fillRect(centre - face, middle - face, face * 2, face * 2);
        const glyph = art.get(`${badge.id}:glyph`);
        if (glyph) {
          const side = face * 1.05;
          ctx.drawImage(glyph, centre - side / 2, middle - side / 2, side, side);
        }
      }
      ctx.restore();
      write(ctx, copy(badgeCopyKey(badge.id, "name")), centre, row.y + layout.coin + 22, layout.cell, 15, sans, {
        colour: colours.text,
        align: "center",
        min: 0.85,
      });
      write(ctx, copy(`achievements.tier.${tier}`), centre, row.y + layout.coin + 44, layout.cell, 13, sans, {
        weight: 600,
        colour: palette.label,
        align: "center",
      });
    }
  }

  // The foot: how many of each tier, best first.
  const byTier = new Map();
  for (const badge of data.badges) {
    const tier = tierName(badge.tier);
    byTier.set(tier, (byTier.get(tier) || 0) + 1);
  }
  let footX = MARGIN;
  const tiers = [...TIER_ORDER].reverse();
  for (const tier of tiers) {
    const heldHere = byTier.get(tier) || 0;
    if (!heldHere) continue;
    if (footX > MARGIN) {
      footX = write(ctx, "·", footX, FOOTER_Y, 20, 15, sans, { colour: colours.muted }) + 14;
    }
    footX = write(ctx, `${copy(`achievements.tier.${tier}`)} ${heldHere}`, footX, FOOTER_Y, 220, 15, sans, {
      weight: 600,
      colour: TIER_PALETTE[tier].label,
    }) + 14;
  }
  if (data.date) {
    write(ctx, data.date, POSTER_WIDTH - MARGIN, FOOTER_Y, 300, 15, sans, { colour: colours.muted, align: "right" });
  }
}

const loaded = new Map();

function loadImage(source) {
  let pending = loaded.get(source);
  if (!pending) {
    pending = new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = source;
    });
    loaded.set(source, pending);
    // One that did not come is asked for again next time.
    pending.then((image) => {
      if (!image) loaded.delete(source);
    });
  }
  return pending;
}

// The glyph of a badge that has no art of its own, as the wall shows it on a
// metal face. The icon library gives nothing to draw from but its components,
// so one is drawn by React into a root of its own and read back as mark-up.
function glyphMarkup(icon, colour) {
  if (typeof document === "undefined" || !icon) return "";
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    flushSync(() => root.render(React.createElement(icon, { size: 64, color: colour, strokeWidth: 2, "aria-hidden": true })));
    return host.firstElementChild ? host.firstElementChild.outerHTML : "";
  } catch {
    return "";
  } finally {
    root.unmount();
  }
}

/** All the pictures the picture needs, each where `drawAchievementsPoster` reads it. */
export async function loadPosterArt(data) {
  const art = new Map();
  const pictures = [loadImage(BOLT_SRC).then((image) => art.set("bolt", image))];
  for (const badge of data.badges) {
    const entry = BADGE_BY_ID.get(badge.id);
    if (entry?.art) pictures.push(loadImage(entry.art).then((image) => art.set(badge.id, image)));
  }
  await Promise.all(pictures);
  // After the pictures: React may not be asked to draw while it is drawing the page.
  const glyphs = [];
  for (const badge of data.badges) {
    const entry = BADGE_BY_ID.get(badge.id);
    if (!entry || entry.art || !entry.icon) continue;
    const palette = TIER_PALETTE[tierName(badge.tier)] || LOCKED_PALETTE;
    const mark = glyphMarkup(entry.icon, palette.glyph);
    if (!mark) continue;
    const source = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(mark)}`;
    glyphs.push(loadImage(source).then((image) => art.set(`${badge.id}:glyph`, image)));
  }
  await Promise.all(glyphs);
  return art;
}

/**
 * The picture drawn on the canvas the page shows, at POSTER_RATIO, and read
 * back as the file to save or copy: what is seen is what is kept. The canvas
 * is the page's own element, sized here.
 */
export async function renderAchievementsPoster(canvas, data) {
  canvas.width = POSTER_WIDTH * POSTER_RATIO;
  canvas.height = POSTER_HEIGHT * POSTER_RATIO;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the picture.");
  drawAchievementsPoster(ctx, data, await loadPosterArt(data));
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The picture could not be read back.");
  return blob;
}
