import { afterEach, describe, expect, it, vi } from "vitest";
import seaSalt from "../../../content/themes/sea-salt.json";
import { DEFAULT_PREVIEW } from "../../../content/themes/built-ins.js";
import { BADGE_CATALOG } from "../badge-catalog";
import { TIER_PALETTE } from "../tier-palette";
import {
  POSTER_HEIGHT,
  POSTER_MAX_BADGES,
  POSTER_RATIO,
  POSTER_WIDTH,
  buildAchievementsPoster,
  drawAchievementsPoster,
  posterColours,
  posterHeading,
  posterLayout,
} from "./achievements-poster";

// The words of the picture, as the registry is asked for them. A line that
// takes a parameter comes back as its key and the parameter.
const WORDS = vi.hoisted(() => ({
  "shared.app_name": "Token Tracker",
  "nav.brand.edition": "Community edition",
  "achievements.share.heading_anon": "My achievements",
  "achievements.tier.bronze": "Bronze",
  "achievements.tier.silver": "Silver",
  "achievements.tier.gold": "Gold",
  "achievements.tier.diamond": "Diamond",
  "achievements.badge.token_titan.name": "Token Titan",
  "achievements.badge.streak.name": "Streak",
  "achievements.badge.podium.name": "Podium",
  "achievements.badge.night_owl.name": "Night Owl",
  "achievements.badge.model_devotion.name": "Model Devotion",
}));

vi.mock("../../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : WORDS[key] || key),
  getCopyLocale: () => "en",
}));
vi.mock("../../../lib/config", () => ({ siteHost: () => "board.example" }));

// A context that writes nothing down but what was asked of it. Text is
// measured as a little over half its size per character, which is all the
// fitting needs to be checked.
function recorder() {
  const calls = [];
  const gradient = { addColorStop: (at, colour) => calls.push(["stop", at, colour]) };
  const ctx = {
    calls,
    font: "",
    fillStyle: "",
    textAlign: "",
    textBaseline: "",
    setTransform: (...args) => calls.push(["setTransform", ...args]),
    fillRect: (x, y, width, height) => calls.push(["fillRect", x, y, width, height, ctx.fillStyle]),
    createRadialGradient: (...args) => (calls.push(["radial", ...args]), gradient),
    createLinearGradient: (...args) => (calls.push(["linear", ...args]), gradient),
    beginPath: () => calls.push(["beginPath"]),
    closePath: () => calls.push(["closePath"]),
    moveTo: () => {},
    arcTo: () => {},
    arc: (x, y, radius) => calls.push(["arc", x, y, radius]),
    fill: () => calls.push(["fill", ctx.fillStyle]),
    clip: () => calls.push(["clip"]),
    save: () => calls.push(["save"]),
    restore: () => calls.push(["restore"]),
    measureText: (value) => {
      const size = Number(/ (\d+(?:\.\d+)?)px/.exec(ctx.font)?.[1] || 10);
      return { width: Array.from(String(value)).length * size * 0.55 };
    },
    fillText: (value, x, y) => calls.push(["text", value, x, y, ctx.fillStyle, ctx.font]),
    drawImage: (image, ...args) => calls.push(["image", image?.name ?? null, ...args.slice(-4)]),
  };
  return ctx;
}

const ofKind = (ctx, kind) => ctx.calls.filter((call) => call[0] === kind);
const written = (ctx) => ofKind(ctx, "text").map((call) => call[1]);

const picture = (name) => ({ name });

describe("achievements poster: layout", () => {
  it.each([
    [0, [1]],
    [1, [1]],
    [6, [6]],
    [7, [4, 3]],
    [9, [5, 4]],
    [12, [6, 6]],
    [15, [8, 7]],
    [16, [8, 8]],
    [17, [8, 8]],
  ])("%i badges stand in rows of %j", (count, rows) => {
    expect(posterLayout(count).rows.map((row) => row.count)).toEqual(rows);
  });

  it("gives six or fewer one row of larger coins, and more two rows of smaller", () => {
    expect(posterLayout(6).coin).toBeGreaterThan(posterLayout(7).coin);
  });

  it("keeps every row inside the margins, above the foot, and centred", () => {
    for (let count = 1; count <= POSTER_MAX_BADGES; count += 1) {
      const layout = posterLayout(count);
      for (const row of layout.rows) {
        const width = row.count * layout.cell + (row.count - 1) * layout.gap;
        expect(row.x).toBeGreaterThanOrEqual(63.9);
        expect(row.x + width).toBeLessThanOrEqual(POSTER_WIDTH - 63.9);
        expect(row.x).toBeCloseTo((POSTER_WIDTH - width) / 2, 6);
        expect(row.y).toBeGreaterThanOrEqual(249.9);
        expect(row.y + layout.coin + 54).toBeLessThanOrEqual(600.1);
      }
    }
  });
});

describe("achievements poster: what it says", () => {
  const badges = [
    { id: "podium", tier: 1 },
    { id: "model_devotion", tier: 0 },
    { id: "token_titan", tier: 3 },
    { id: "not-a-badge", tier: 4 },
    { id: "streak", tier: 2 },
    { id: "night_owl", tier: 1 },
  ];

  afterEach(() => vi.useRealTimers());

  it("keeps the badges held, best first, and names the site and the date", () => {
    const data = buildAchievementsPoster({ achievements: badges, name: "  Ada  ", date: "Dec 20, 2026" });
    expect(data.badges).toEqual([
      { id: "token_titan", tier: 3 },
      { id: "streak", tier: 2 },
      { id: "podium", tier: 1 },
      { id: "night_owl", tier: 1 },
    ]);
    expect(data.name).toBe("Ada");
    expect(data.site).toBe("board.example");
    expect(data.total).toBe(BADGE_CATALOG.length);
    expect(data.date).toBe("Dec 20, 2026");
  });

  it("takes the site it is given over the one the page is on", () => {
    expect(buildAchievementsPoster({ achievements: badges, site: "self.example" }).site).toBe("self.example");
  });

  it("keeps a site said to be none, and does not look one up for it", () => {
    expect(buildAchievementsPoster({ achievements: badges, site: "" }).site).toBe("");
    expect(buildAchievementsPoster({ achievements: badges }).site).toBe("board.example");
  });

  it("dates itself in the page's language when no date is given", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 20, 12));
    expect(buildAchievementsPoster({ achievements: badges }).date).toBe("Dec 20, 2026");
  });

  it("shows no more than sixteen", () => {
    const every = BADGE_CATALOG.map((entry, index) => ({ id: entry.id, tier: (index % 4) + 1 }));
    const data = buildAchievementsPoster({ achievements: [...every, ...every], date: "x" });
    expect(data.badges).toHaveLength(POSTER_MAX_BADGES);
  });

  it("wears the default look's colours, or a theme's own, in the mode in use", () => {
    expect(posterColours(null, "light")).toEqual({
      accent: DEFAULT_PREVIEW.light.accent,
      bg: DEFAULT_PREVIEW.light.bg,
      surface: DEFAULT_PREVIEW.light.surface,
      text: DEFAULT_PREVIEW.light.text,
      muted: DEFAULT_PREVIEW.light.muted,
    });
    expect(posterColours(null, "dark").bg).toBe(DEFAULT_PREVIEW.dark.bg);
    expect(posterColours(seaSalt, "dark").accent.toLowerCase()).toBe(seaSalt.colors.dark.accent.toLowerCase());
    expect(posterColours(seaSalt, "light").accent.toLowerCase()).toBe(seaSalt.colors.light.accent.toLowerCase());
  });

  it("heads the picture with the name, or with nobody's", () => {
    expect(posterHeading(buildAchievementsPoster({ achievements: badges, name: "Ada", date: "x" }))).toBe(
      'achievements.share.heading:{"name":"Ada"}',
    );
    expect(posterHeading(buildAchievementsPoster({ achievements: badges, date: "x" }))).toBe("My achievements");
  });
});

describe("achievements poster: drawing", () => {
  const held = [
    { id: "token_titan", tier: 3 },
    { id: "streak", tier: 2 },
    { id: "podium", tier: 1 },
    { id: "night_owl", tier: 1 },
    { id: "model_devotion", tier: 2 },
  ];
  const colours = posterColours(null, "dark");
  const data = { name: "Ada", site: "board.example", badges: held, total: BADGE_CATALOG.length, colours, date: "Dec 20, 2026" };

  function drawn(art) {
    const ctx = recorder();
    drawAchievementsPoster(ctx, data, new Map(art));
    return ctx;
  }

  it("starts on the page's own colour, at twice the size", () => {
    const ctx = drawn([["bolt", picture("bolt")]]);
    expect(ctx.calls[0]).toEqual(["setTransform", POSTER_RATIO, 0, 0, POSTER_RATIO, 0, 0]);
    expect(ctx.calls[1]).toEqual(["fillRect", 0, 0, POSTER_WIDTH, POSTER_HEIGHT, colours.bg]);
  });

  it("sets the white bolt on a tile of the accent, so it reads on a light page", () => {
    const withBolt = drawn([["bolt", picture("bolt")]]);
    expect(ofKind(withBolt, "fill")[0]).toEqual(["fill", colours.accent]);
    expect(ofKind(withBolt, "image")[0].slice(0, 2)).toEqual(["image", "bolt"]);
    // the name stands further from the margin with the mark than without it
    const nameWith = ofKind(withBolt, "text").find((call) => call[1] === "Token Tracker")[2];
    const nameWithout = ofKind(drawn([]), "text").find((call) => call[1] === "Token Tracker")[2];
    expect(nameWith - nameWithout).toBe(46);
  });

  it("writes the head, the title, the count, the site and the date", () => {
    const lines = written(drawn([]));
    expect(lines).toEqual(expect.arrayContaining([
      "Token Tracker",
      "Community edition",
      "board.example",
      'achievements.share.heading:{"name":"Ada"}',
      String(held.length),
      ` / ${BADGE_CATALOG.length}`,
      "Dec 20, 2026",
    ]));
  });

  it("names each badge and its tier, and counts the tiers at the foot, best first", () => {
    const lines = written(drawn([]));
    for (const badge of held) {
      expect(lines).toContain(WORDS[`achievements.badge.${badge.id}.name`]);
    }
    expect(lines).toContain("Gold");
    expect(lines).toContain("Silver");
    expect(lines).toContain("Bronze");
    expect(lines).not.toContain("Diamond");
    const foot = lines.slice(lines.indexOf("Gold 1"));
    expect(foot).toEqual(["Gold 1", "·", "Silver 2", "·", "Bronze 2", "Dec 20, 2026"]);
  });

  it("draws each coin in the metal of its tier with its art inside, and the glyph of one without art", () => {
    const art = [
      ["bolt", picture("bolt")],
      ["token_titan", picture("token-titan.png")],
      ["streak", picture("streak.png")],
      ["podium", picture("podium.png")],
      ["night_owl", picture("night-owl.png")],
      ["model_devotion:glyph", picture("gem.svg")],
    ];
    const ctx = drawn(art);
    const images = ofKind(ctx, "image").map((call) => call[1]);
    expect(images).toEqual(["bolt", "token-titan.png", "streak.png", "podium.png", "night-owl.png", "gem.svg"]);
    const layout = posterLayout(held.length);
    // the ring, then the face inside it, for each of the five
    expect(ofKind(ctx, "arc").map((call) => call[3])).toEqual(
      held.flatMap(() => [layout.coin / 2, layout.coin / 2 - layout.ring]),
    );
    // the ring: once, and the face: once, for each of the five
    const stops = ofKind(ctx, "stop").map((call) => call[2]);
    expect(stops).toContain(TIER_PALETTE.gold.rim[0]);
    expect(stops).toContain(TIER_PALETTE.bronze.ring);
    expect(stops).toContain(TIER_PALETTE.silver.face[1]);
  });

  it("leaves a badge without art and without its glyph a metal face alone", () => {
    const ctx = drawn([]);
    expect(ofKind(ctx, "image")).toEqual([]);
    // five faces cut out, five names, five tiers
    expect(ofKind(ctx, "clip")).toHaveLength(held.length);
    const names = ["Token Titan", "Streak", "Podium", "Night Owl", "Model Devotion"];
    expect(written(ctx).filter((line) => names.includes(line))).toHaveLength(held.length);
  });

  it("cuts a name too long for its coin with an ellipsis, and a title only once it is as small as it gets", () => {
    const long = { ...data, name: "x".repeat(200) };
    const shortName = WORDS["achievements.badge.night_owl.name"];
    WORDS["achievements.badge.night_owl.name"] = "A very long name that cannot fit under a coin at all";
    try {
      const ctx = recorder();
      drawAchievementsPoster(ctx, long, new Map());
      const texts = ofKind(ctx, "text");
      const name = texts.find((call) => String(call[1]).startsWith("A very long"));
      expect(String(name[1]).endsWith("…")).toBe(true);
      expect(name[5]).toMatch(/^500 12\.8px /);
      // the title: no smaller than seven tenths of its size, and cut there
      const title = texts.find((call) => String(call[1]).startsWith('achievements.share.heading'));
      expect(String(title[1]).endsWith("…")).toBe(true);
      expect(title[5]).toMatch(/^650 32\.2px /);
    } finally {
      WORDS["achievements.badge.night_owl.name"] = shortName;
    }
  });

  it("says nothing of a site it was not given", () => {
    const lines = written((() => {
      const ctx = recorder();
      drawAchievementsPoster(ctx, { ...data, site: "" }, new Map());
      return ctx;
    })());
    expect(lines).not.toContain("board.example");
  });
});
