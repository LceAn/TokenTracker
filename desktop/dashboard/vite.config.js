import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import os from "node:os";
import { copyRegistryPlugin } from "./scripts/copy-registry-plugin.mjs";
import { wrappedRuntimePlugin } from "./scripts/wrapped-runtime-plugin.mjs";
import { addLeaderboardPreloads, leaderboardModules, profileDocument } from "./scripts/leaderboard-preload.mjs";
import { glassShaderSources } from "./scripts/glass-shader-sources.mjs";
import { validateInsforgeBuildEnv } from "./src/lib/insforge-deployment-config.mjs";

const COPY_REQUIRED_KEYS = [
  "landing.meta.title",
  "landing.meta.description",
  "landing.meta.og_site_name",
  "landing.meta.og_type",
  "landing.meta.twitter_card",
  "landing.discovery.tracked_usage",
  "landing.discovery.limits_summary",
  "landing.discovery.faq_usage",
  "share.meta.title",
  "share.meta.description",
  "share.meta.og_site_name",
  "share.meta.og_type",
  "share.meta.twitter_card",
];

// Absolute links in the HTML shell (canonical, Open Graph, JSON-LD) have to
// name the site the build is served from. A self-hosted instance sets
// VITE_TOKENTRACKER_SITE_URL; without it the fork's hosted instance is assumed.
const DEFAULT_SITE_ORIGIN = "https://token.lcean.com";
// Origin of the upstream project. Nothing the fork ships should link here;
// rewriting it at build time keeps a stray reference from sending a visitor to
// the official site while leaving the upstream repository (a different host)
// available for the "built on" credit.
const OFFICIAL_SITE_ORIGIN = "https://www.tokentracker.cc";

function resolveSiteOrigin(value) {
  const raw = String(value || "").trim();
  if (!raw) return DEFAULT_SITE_ORIGIN;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("VITE_TOKENTRACKER_SITE_URL must be an absolute http(s) URL (value not logged)");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("VITE_TOKENTRACKER_SITE_URL must use http or https (value not logged)");
  }
  return parsed.origin;
}

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const COPY_PATH = path.join(ROOT_DIR, "src", "content", "copy.csv");
const PACKAGE_JSON_PATH = path.resolve(ROOT_DIR, "..", "package.json");
const REPO_ROOT = path.resolve(ROOT_DIR, "..");
const LOCAL_SYNC_TIMEOUT_MS = 120_000;

function loadAppVersion() {
  try {
    const raw = fs.readFileSync(PACKAGE_JSON_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return String(parsed?.version || "").trim() || null;
  } catch (error) {
    console.warn("[tokentracker] Failed to read package.json version:", error.message);
    return null;
  }
}

function parseCsv(raw) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];

    if (inQuotes) {
      if (ch === '"') {
        const next = raw[i + 1];
        if (next === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      continue;
    }

    if (ch === ",") {
      row.push(field);
      field = "";
      continue;
    }

    if (ch === "\n") {
      row.push(field);
      field = "";
      if (!row.every((cell) => cell.trim() === "")) {
        rows.push(row);
      }
      row = [];
      continue;
    }

    if (ch === "\r") {
      continue;
    }

    field += ch;
  }

  row.push(field);
  if (!row.every((cell) => cell.trim() === "")) {
    rows.push(row);
  }

  return rows;
}

function loadCopyRegistry() {
  let raw = "";
  try {
    raw = fs.readFileSync(COPY_PATH, "utf8");
  } catch (error) {
    console.warn("[tokentracker] Failed to read copy registry:", error.message);
    return new Map();
  }

  const rows = parseCsv(raw);
  if (!rows.length) return new Map();

  const header = rows[0].map((cell) => cell.trim());
  const keyIndex = header.indexOf("key");
  const textIndex = header.indexOf("text");
  if (keyIndex === -1 || textIndex === -1) {
    console.warn("[tokentracker] Copy registry missing key/text columns.");
    return new Map();
  }

  const map = new Map();
  rows.slice(1).forEach((cells) => {
    const key = String(cells[keyIndex] || "").trim();
    if (!key) return;
    const text = String(cells[textIndex] ?? "").trim();
    map.set(key, text);
  });

  return map;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildMeta(prefix = "landing", siteOrigin = DEFAULT_SITE_ORIGIN) {
  const map = loadCopyRegistry();
  const read = (key) => map.get(`${prefix}.meta.${key}`) || "";

  const missing = COPY_REQUIRED_KEYS.filter((key) => !map.has(key));
  if (missing.length) {
    console.warn("[tokentracker] Copy registry missing keys:", missing.join(", "));
  }

  return {
    title: read("title"),
    description: read("description"),
    ogSiteName: read("og_site_name"),
    ogType: read("og_type"),
    // Canonical URL and preview image are build constants, not copy: they must
    // name the deployment being built and must not be translated.
    ogImage: `${siteOrigin}/dashboard-dark.png`,
    ogUrl: `${siteOrigin}${prefix === "share" ? "/share" : "/"}`,
    twitterCard: read("twitter_card"),
    discoveryTrackedUsage: map.get("landing.discovery.tracked_usage") || "",
    discoveryLimitsSummary: map.get("landing.discovery.limits_summary") || "",
    discoveryFaqUsage: map.get("landing.discovery.faq_usage") || "",
  };
}

function resolveMetaPrefix(ctx) {
  const rawPath = String(ctx?.path || ctx?.filename || ctx?.originalUrl || "").toLowerCase();
  if (rawPath.includes("share")) return "share";
  return "landing";
}

function injectRichMeta(html, prefix, siteOrigin = DEFAULT_SITE_ORIGIN) {
  const meta = buildMeta(prefix, siteOrigin);
  const replacements = {
    __TOKENTRACKER_SITE_ORIGIN__: siteOrigin,
    __TOKENTRACKER_TITLE__: meta.title,
    __TOKENTRACKER_DESCRIPTION__: meta.description,
    __TOKENTRACKER_OG_SITE_NAME__: meta.ogSiteName,
    __TOKENTRACKER_OG_TITLE__: meta.title,
    __TOKENTRACKER_OG_DESCRIPTION__: meta.description,
    __TOKENTRACKER_OG_IMAGE__: meta.ogImage,
    __TOKENTRACKER_OG_TYPE__: meta.ogType,
    __TOKENTRACKER_OG_URL__: meta.ogUrl,
    __TOKENTRACKER_TWITTER_CARD__: meta.twitterCard,
    __TOKENTRACKER_TWITTER_TITLE__: meta.title,
    __TOKENTRACKER_TWITTER_DESCRIPTION__: meta.description,
    __TOKENTRACKER_TWITTER_IMAGE__: meta.ogImage,
    __TOKENTRACKER_DISCOVERY_LIMITS_SUMMARY__: meta.discoveryLimitsSummary,
    __TOKENTRACKER_DISCOVERY_FAQ_USAGE__: meta.discoveryFaqUsage,
  };

  let output = html;
  for (const [token, value] of Object.entries(replacements)) {
    output = output.replaceAll(token, escapeHtml(value));
  }
  // This placeholder is inside a JSON-LD string, where HTML entities would
  // change the value. Escape JSON syntax and prevent a closing script tag.
  output = output.replaceAll(
    "__TOKENTRACKER_DISCOVERY_TRACKED_USAGE__",
    JSON.stringify(meta.discoveryTrackedUsage).slice(1, -1).replaceAll("<", "\\u003c"),
  );
  // Anything still naming the official site would send this deployment's
  // visitors to another operator's product. Point it at the site being built.
  output = output.replaceAll(OFFICIAL_SITE_ORIGIN, siteOrigin);
  return output;
}

function richLinkMetaPlugin(siteOrigin = DEFAULT_SITE_ORIGIN) {
  return {
    name: "tokentracker-rich-link-meta",
    transformIndexHtml(html, ctx) {
      return injectRichMeta(html, resolveMetaPrefix(ctx), siteOrigin);
    },
  };
}

// Per-route static SEO/AEO pages. The dashboard is a single-page app that serves
// one index.html for every route, with a canonical hardcoded to the homepage.
// Google therefore collapses /ip-check and /leaderboard into "/" ("Page with
// redirect" / "Alternate page with canonical"), so those routes never rank on
// their own. To fix indexability WITHOUT adding rollup inputs (which reshuffle
// shared chunks and have historically broken the native OAuth callback — see
// CLAUDE.md), we clone the built dist/index.html in closeBundle and rewrite the
// canonical, social meta, <title>, description, JSON-LD, and the crawlable
// aeo-seed-content block per route. Vercel rewrites map the clean URLs to these
// files (see vercel.json). Runtime JS still boots the SPA and renders the real
// route, so users see the interactive page while crawlers get a self-canonical,
// route-specific document.
const ROUTE_SEO_PAGES = [
  {
    file: "ip-check.html",
    url: "https://www.tokentracker.cc/ip-check",
    title: "Claude IP Check — Exit IP Reputation, Geo & Risk Score",
    description:
      "Free Claude IP check: see the exit IP used to reach Claude Code plus reputation, geo and cleanliness/risk (纯净度/风险) signals that can trigger sign-in blocks or rate limits.",
    jsonld: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          "@id": "https://www.tokentracker.cc/#organization",
          name: "Token Tracker",
          url: "https://www.tokentracker.cc/",
        },
        {
          "@type": "WebPage",
          "@id": "https://www.tokentracker.cc/ip-check#webpage",
          url: "https://www.tokentracker.cc/ip-check",
          name: "Claude IP Check — Exit IP Reputation, Geo & Risk Score",
          isPartOf: { "@id": "https://www.tokentracker.cc/#website" },
          description:
            "Check the exit IP used to reach Claude Code, with reputation, geolocation and cleanliness/risk (纯净度/风险) signals.",
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: "https://www.tokentracker.cc/" },
            { "@type": "ListItem", position: 2, name: "Claude IP Check", item: "https://www.tokentracker.cc/ip-check" },
          ],
        },
        {
          "@type": "FAQPage",
          mainEntity: [
            {
              "@type": "Question",
              name: "What is a Claude IP check?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "A Claude IP check shows the public exit IP that your network uses to reach Claude Code and Claude.ai, along with its reputation, geolocation and cleanliness/risk score, so you can tell whether the IP is likely to trigger sign-in blocks, verification, or rate limits.",
              },
            },
            {
              "@type": "Question",
              name: "Why does my Claude exit IP reputation matter?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Anthropic and its anti-abuse providers score the reputation of the exit IP. Shared, datacenter, VPN, or previously abused IPs (low 纯净度 / high 风险) are more likely to face extra verification, throttling, or blocked logins, even on a paid plan.",
              },
            },
            {
              "@type": "Question",
              name: "How do I check the exit IP used for Claude Code?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Open the Token Tracker IP check page. It detects your current public exit IP and shows its geolocation, network type, and reputation/risk signals so you can decide whether to switch networks before using Claude Code.",
              },
            },
          ],
        },
      ],
    },
    seed: `<main class="aeo-seed-content" aria-label="Claude IP Check AI-readable summary">
      <h1>Claude IP Check: exit IP reputation, geolocation and cleanliness/risk score</h1>
      <p>
        This free Claude IP check detects the public exit IP your network uses to reach Claude Code and
        Claude.ai, then reports its reputation, geolocation, network type, and a cleanliness/risk score.
        A low-reputation, datacenter, VPN, or previously abused exit IP is more likely to trigger extra
        sign-in verification, rate limiting, or blocked logins — even on a paid Claude plan.
      </p>
      <h2>Claude IP 纯净度与风险检测</h2>
      <p>
        本页用于检测你访问 Claude Code / Claude.ai 时使用的出口 IP：展示该 IP 的归属地、网络类型、
        信誉度与"纯净度 / 风险"评分。共享 IP、机房 IP、VPN 或历史被滥用的 IP 通常纯净度低、风险高，
        更容易触发 Claude 的登录验证、限速甚至封禁。检测后可据此决定是否更换网络再使用 Claude Code。
      </p>
      <h2>What this Claude IP check reports</h2>
      <ul>
        <li>Your current public exit IP address (the IP Anthropic actually sees).</li>
        <li>Geolocation and network type (residential, datacenter, mobile, VPN/proxy).</li>
        <li>IP reputation and a cleanliness/risk score (纯净度 / 风险).</li>
        <li>Whether the IP is likely to trigger Claude sign-in verification or rate limits.</li>
      </ul>
      <h2>Part of Token Tracker</h2>
      <p>
        Token Tracker is a free, open-source, local-first dashboard that monitors AI token usage and cost
        across 27 AI coding tools including Claude Code. Install with <code>npx tokentracker-cli</code>.
      </p>
    </main>`,
  },
  {
    file: "leaderboard.html",
    url: "https://www.tokentracker.cc/leaderboard",
    title: "AI Coding Token Usage Leaderboard — Claude, Codex, Cursor",
    description:
      "Public Token Tracker leaderboard ranking AI coding token usage across Claude Code, Codex, Cursor, Gemini and 27 tools. Opt-in, privacy-first — token counts only, never prompts.",
    jsonld: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          "@id": "https://www.tokentracker.cc/#organization",
          name: "Token Tracker",
          url: "https://www.tokentracker.cc/",
        },
        {
          "@type": "WebPage",
          "@id": "https://www.tokentracker.cc/leaderboard#webpage",
          url: "https://www.tokentracker.cc/leaderboard",
          name: "AI Coding Token Usage Leaderboard",
          isPartOf: { "@id": "https://www.tokentracker.cc/#website" },
          description:
            "Public leaderboard ranking opt-in AI coding token usage across Claude Code, Codex, Cursor, Gemini and 27 tools.",
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: "https://www.tokentracker.cc/" },
            { "@type": "ListItem", position: 2, name: "Leaderboard", item: "https://www.tokentracker.cc/leaderboard" },
          ],
        },
      ],
    },
    seed: `<main class="aeo-seed-content" aria-label="AI Coding Token Usage Leaderboard AI-readable summary">
      <h1>AI coding token usage leaderboard</h1>
      <p>
        The Token Tracker leaderboard ranks opt-in AI coding token usage across Claude Code, OpenAI Codex,
        Cursor, Gemini CLI and 27 supported tools. It is privacy-first: entries are opt-in and expose token
        counts only — never prompts or conversation content. See how your AI coding token consumption
        compares with other developers by model, tool, and time window.
      </p>
      <h2>How the leaderboard works</h2>
      <ul>
        <li>Opt-in only — you choose whether to appear, using a public display name.</li>
        <li>Token counts only — never prompts, code, or conversation content.</li>
        <li>Ranks usage across Claude Code, Codex, Cursor, Gemini and 27 AI coding tools.</li>
        <li>Powered by optional Token Tracker cloud sync; local-first by default.</li>
      </ul>
      <h2>Part of Token Tracker</h2>
      <p>
        Token Tracker is a free, open-source, local-first dashboard that monitors AI token usage and cost
        across 27 AI coding tools. Install with <code>npx tokentracker-cli</code>.
      </p>
    </main>`,
  },
  {
    file: "reset-radar.html",
    url: "https://www.tokentracker.cc/reset-radar",
    title: "Reset Radar — Live Codex, Claude Code & Antigravity Quota Reset Alerts",
    description:
      "Live official Codex, Claude Code, and Antigravity quota reset announcements and verified reset history powered by Reset Beacon, Claude Resets, and Antigravity Resets.",
    jsonld: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          "@id": "https://www.tokentracker.cc/#organization",
          name: "Token Tracker",
          url: "https://www.tokentracker.cc/",
        },
        {
          "@type": "WebPage",
          "@id": "https://www.tokentracker.cc/reset-radar#webpage",
          url: "https://www.tokentracker.cc/reset-radar",
          name: "Reset Radar",
          isPartOf: { "@id": "https://www.tokentracker.cc/#website" },
          description:
            "Live official Codex, Claude Code, and Antigravity quota reset announcements and verified history.",
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: "https://www.tokentracker.cc/" },
            { "@type": "ListItem", position: 2, name: "Reset Radar", item: "https://www.tokentracker.cc/reset-radar" },
          ],
        },
      ],
    },
    seed: `<main class="aeo-seed-content" aria-label="Reset Radar summary">
      <h1>Reset Radar</h1>
      <p>
        Live official Codex, Claude Code, and Antigravity quota reset announcements and verified reset history from Reset Beacon, Claude Resets, and Antigravity Resets.
      </p>
    </main>`,
  },
  // This fork: the page of what the community edition adds, and the site's
  // themes page. Authored against the original site's origin like the rest,
  // and rewritten to the instance's own at build (see closeBundle).
  {
    file: "features.html",
    url: "https://www.tokentracker.cc/features",
    title: "Token Tracker community edition: what it adds, and how the three ways to run it compare",
    description:
      "What the community edition of Token Tracker adds — a hosted leaderboard you can run yourself, devices merged into one account, themes and liquid glass — compared row by row with the desktop apps on their own and with the original project's cloud.",
    jsonld: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          "@id": "https://www.tokentracker.cc/#organization",
          name: "Token Tracker",
          url: "https://www.tokentracker.cc/",
        },
        {
          "@type": "WebPage",
          "@id": "https://www.tokentracker.cc/features#webpage",
          url: "https://www.tokentracker.cc/features",
          name: "Token Tracker community edition: what it adds, and how the three ways to run it compare",
          isPartOf: { "@id": "https://www.tokentracker.cc/#website" },
          description:
            "What the community edition of Token Tracker adds, compared row by row with the desktop apps on their own and with the original project's cloud.",
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: "https://www.tokentracker.cc/" },
            { "@type": "ListItem", position: 2, name: "Community edition", item: "https://www.tokentracker.cc/features" },
          ],
        },
      ],
    },
    seed: `<main class="aeo-seed-content" aria-label="Token Tracker community edition: what it adds">
      <h1>Token Tracker community edition: what it adds</h1>
      <p>
        The community edition is a fork of Token Tracker, the local-first dashboard for AI coding usage —
        Claude Code, Codex, Cursor and more. It keeps everything the desktop apps do and adds a hosted
        instance you can run yourself, devices merged into one account, a history brought over from
        another server, themes and liquid glass over the whole interface, and more.
      </p>
      <h2>Three ways to run it</h2>
      <ul>
        <li>The desktop apps on their own: free, no account, nothing leaves the computer.</li>
        <li>The community edition's hosted instance, or one you run yourself: the leaderboard, sync between devices and a public profile page.</li>
        <li>The original project's cloud: free or paid, by the original author.</li>
      </ul>
      <h2>The comparison, row by row</h2>
      <p>
        One row per capability and one column per way of running it: a check, a half mark or a dash.
        The table can show only the rows where the three differ, or only what the community edition has.
      </p>
      <h2>社区版多了什么</h2>
      <p>
        Token Tracker 社区版是原项目的分支：本地优先的 AI 编程用量面板，支持 Claude Code、Codex、Cursor 等。
        在桌面程序的基础上，多了可以自己搭建的在线版和排行榜、多设备合并到同一个账号、从别的服务器搬来历史数据、
        整个界面的主题和液态玻璃。这一页把三种用法逐项对比：桌面程序单独用、社区版在线版（或自部署）、原项目的云。
      </p>
    </main>`,
  },
  {
    file: "themes.html",
    url: "https://www.tokentracker.cc/themes",
    title: "Themes for Token Tracker — copy a theme's code and paste it in Settings",
    description:
      "Themes for the community edition of Token Tracker: each is one piece of JSON holding the colours, the glass and the corners of the interface. Copy a theme's code here and paste it under Settings, Appearance, Theme.",
    jsonld: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          "@id": "https://www.tokentracker.cc/#organization",
          name: "Token Tracker",
          url: "https://www.tokentracker.cc/",
        },
        {
          "@type": "WebPage",
          "@id": "https://www.tokentracker.cc/themes#webpage",
          url: "https://www.tokentracker.cc/themes",
          name: "Themes for Token Tracker",
          isPartOf: { "@id": "https://www.tokentracker.cc/#website" },
          description:
            "Themes for the community edition of Token Tracker: one piece of JSON each, holding the colours, the glass and the corners of the interface.",
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: "https://www.tokentracker.cc/" },
            { "@type": "ListItem", position: 2, name: "Themes", item: "https://www.tokentracker.cc/themes" },
          ],
        },
      ],
    },
    seed: `<main class="aeo-seed-content" aria-label="Themes for Token Tracker">
      <h1>Themes for Token Tracker</h1>
      <p>
        A theme is one piece of JSON in the tt-theme/v1 format: the colours of the interface for light and dark,
        how much glass it wears, and how round its corners are. Copy a theme's code on this page and paste it
        under Settings, Appearance, Theme, and the whole interface follows.
      </p>
      <h2>How a theme is made</h2>
      <p>
        Name an id, a name, an author and a version; then colors, with light and dark each naming six colours
        (accent, bg, surface, text, muted, border) as hex; glass, shape and backdrop, each optional and taking
        its default when left out. The words must stand out from their background, or the theme is refused on import.
      </p>
      <h2>Token Tracker 主题</h2>
      <p>
        一个主题就是一份 tt-theme/v1 格式的 JSON：浅色和深色各六个颜色、玻璃的强度和透明度、圆角。
        在这一页复制主题的代码，到「设置 → 外观 → 主题」里粘贴，整个界面跟着换。
      </p>
    </main>`,
  },
  // This fork: the site's About page — what the current version brings and how it differs from the original project.
  {
    file: "about.html",
    url: "https://www.tokentracker.cc/about",
    title: "About Token Tracker Community — the fork of Token Tracker: what is new and what it adds",
    description:
      "Token Tracker Community is a free fork of Token Tracker: the same local-first dashboard for AI coding usage and cost, with a hosted edition you can run yourself, devices merged into one account, and themes and glass over the whole interface. See what the current version brings and how it differs from the original project.",
    jsonld: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          "@id": "https://www.tokentracker.cc/#organization",
          name: "Token Tracker",
          url: "https://www.tokentracker.cc/",
        },
        {
          "@type": "WebPage",
          "@id": "https://www.tokentracker.cc/about#webpage",
          url: "https://www.tokentracker.cc/about",
          name: "About Token Tracker Community",
          isPartOf: { "@id": "https://www.tokentracker.cc/#website" },
          description:
            "What the community edition of Token Tracker is, what the current version brings, how it differs from the original project, and the versions before it.",
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: "https://www.tokentracker.cc/" },
            { "@type": "ListItem", position: 2, name: "About", item: "https://www.tokentracker.cc/about" },
          ],
        },
      ],
    },
    seed: `<main class="aeo-seed-content" aria-label="About Token Tracker Community">
      <h1>About Token Tracker Community</h1>
      <p>
        Token Tracker Community is a fork of Token Tracker, the free and open-source dashboard for AI coding usage and cost.
        It is the same local-first app, with a hosted edition you can run yourself, devices merged into one account, and themes
        and glass over the whole interface. This page says which version is out, what it brings, how it differs from the original
        project, and which versions came before.
      </p>
      <h2>What this version brings</h2>
      <p>
        The release notes of the current version, as the project's changelog writes them: what was added, what got better and
        what was fixed, each change with the whole of its note. A link goes to the release page and to the whole changelog.
      </p>
      <h2>How it differs from the original</h2>
      <p>
        The nine things worth naming first, the three ways to run it (the local app, this fork's hosted edition, the original
        project's cloud), and the comparison row by row: the same table the app shows under About.
      </p>
      <h2>关于 Token Tracker 社区版</h2>
      <p>
        Token Tracker 社区版是原项目的分支：同一个本地优先的 AI 编程用量面板，多了可以自己搭的在线版、多台设备合并到一个账号、
        整个界面的主题和玻璃。这一页写的是现在是哪个版本、这一版带来了什么、和原版差在哪里，以及以前的版本。
      </p>
    </main>`,
  },
];

// Static files that Vite copies verbatim cannot take part in
// transformIndexHtml, but their absolute URLs still have to name this
// deployment. They are authored with __TOKENTRACKER_SITE_ORIGIN__ and resolved
// here after the bundle is written.
const INSTANCE_PUBLIC_FILES = ["sitemap.xml", "robots.txt", "llms.txt", "feed.xml"];

function instancePublicFilesPlugin(siteOrigin = DEFAULT_SITE_ORIGIN) {
  return {
    name: "tokentracker-instance-public-files",
    apply: "build",
    closeBundle() {
      for (const file of INSTANCE_PUBLIC_FILES) {
        const target = path.join(ROOT_DIR, "dist", file);
        let contents;
        try {
          contents = fs.readFileSync(target, "utf8");
        } catch {
          continue;
        }
        if (!contents.includes("__TOKENTRACKER_SITE_ORIGIN__")) continue;
        fs.writeFileSync(target, contents.replaceAll("__TOKENTRACKER_SITE_ORIGIN__", siteOrigin), "utf8");
      }
    },
  };
}

function routeSeoPagesPlugin(siteOrigin = DEFAULT_SITE_ORIGIN) {
  let basePath;
  let distDir;
  let modules = [];
  let profileModules = [];
  return {
    name: "tokentracker-route-seo-pages",
    apply: "build",
    configResolved(config) {
      basePath = config.base;
      distDir = path.resolve(config.root, config.build.outDir);
    },
    generateBundle(_options, bundle) {
      modules = leaderboardModules(bundle, basePath);
      profileModules = leaderboardModules(bundle, basePath, "LeaderboardProfilePage");
    },
    closeBundle() {
      const indexPath = path.join(distDir, "index.html");
      let base;
      try {
        base = fs.readFileSync(indexPath, "utf8");
      } catch (error) {
        console.warn("[tokentracker] route SEO: dist/index.html not found, skipping.", error.message);
        return;
      }
      // A single static shell for /u/:id. No identifier or response is
      // embedded here. The existing client still resolves access per visit.
      fs.writeFileSync(path.join(distDir, "profile.html"), profileDocument(base, profileModules), "utf8");
      for (const route of ROUTE_SEO_PAGES) {
        let html = base;
        const title = escapeHtml(route.title);
        const description = escapeHtml(route.description);
        html = html
          .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${route.url}$2`)
          .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${route.url}$2`)
          .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
          .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${title}$2`)
          .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${title}$2`)
          .replace(/(<meta name="description" content=")[^"]*(")/, `$1${description}$2`)
          .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${description}$2`)
          .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${description}$2`)
          .replace(/<main class="aeo-seed-content"[\s\S]*?<\/main>/, () => route.seed);
        if (route.jsonld) {
          const ldMarkup = `<script type="application/ld+json">\n${JSON.stringify(route.jsonld, null, 2)}\n    </script>`;
          html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () => ldMarkup);
        }
        // Route metadata above is authored against the official site; rewrite
        // it to whichever instance this build is for.
        html = html.replaceAll(OFFICIAL_SITE_ORIGIN, siteOrigin);
        if (route.file === "leaderboard.html") html = addLeaderboardPreloads(html, modules);
        fs.writeFileSync(path.join(distDir, route.file), html, "utf8");
        console.log(`[tokentracker] route SEO page emitted: dist/${route.file}`);
      }
    },
  };
}

// 本地数据 API 插件 - 直接读取 ~/.tokentracker/tracker/queue.jsonl
// 本地 API 处理函数
function trimCommandOutput(value, maxLength = 4000) {
  const text = String(value || "");
  if (text.length <= maxLength) return text;
  return text.slice(text.length - maxLength);
}

function readJsonBodyVite(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        if (!raw.trim()) return resolve({});
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

async function runLocalSyncCommand(extraEnv = {}, opts = {}) {
  return await new Promise((resolve, reject) => {
    const args = ["tokentracker-cli", "sync"];
    if (opts.auto === true) args.push("--auto");
    if (opts.background === true) args.push("--background");
    if (opts.allLocalSources === true) args.push("--all-local-sources");
    if (opts.drain === true) args.push("--drain");
    const child = spawn(process.platform === "win32" ? "npx.cmd" : "npx", args, {
      cwd: REPO_ROOT,
      env: { ...process.env, ...extraEnv },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let settled = false;

    const finish = (handler, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      handler(value);
    };

    const timeoutId = setTimeout(() => {
      child.kill("SIGTERM");
      finish(reject, Object.assign(new Error("Local sync timed out after 120 seconds"), {
        code: "SYNC_TIMEOUT",
        stdout: trimCommandOutput(stdout),
        stderr: trimCommandOutput(stderr),
      }));
    }, LOCAL_SYNC_TIMEOUT_MS);

    child.stdout?.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr?.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", (error) => {
      finish(reject, Object.assign(error, {
        stdout: trimCommandOutput(stdout),
        stderr: trimCommandOutput(stderr),
      }));
    });

    child.on("close", (code) => {
      const result = {
        code: code ?? 1,
        stdout: trimCommandOutput(stdout),
        stderr: trimCommandOutput(stderr),
      };

      if (code === 0) {
        finish(resolve, result);
        return;
      }

      finish(reject, Object.assign(new Error(result.stderr || result.stdout || `Local sync exited with code ${result.code}`), result));
    });
  });
}

// Per-model pricing — delegated to src/lib/pricing/ (CJS). vite.config.js is
// ESM but createRequire (already imported above) gives us first-class CJS
// interop. The pricing module loads its bundled seed snapshot synchronously
// at require-time, so dev-server mocks still get LiteLLM-backed cost data.
const __viteRequire = createRequire(import.meta.url);
const __pricing = __viteRequire(path.resolve(REPO_ROOT, "src/lib/pricing"));
const { getModelPricing, computeRowCost, computeRowTierCosts } = __pricing;

// Speed-tier subset columns the real /usage-model-breakdown sums per model
// (issue 886); the dev mock mirrors that shape so the dashboard tier UI gets
// exercised in dev too.
const SPEED_TIER_SUBSET_PREFIXES = ["priority_", "ultrafast_"];
const SPEED_TIER_SUBSET_TOKEN_FIELDS = [
  "input_tokens",
  "cached_input_tokens",
  "cache_creation_input_tokens",
  "output_tokens",
  "reasoning_output_tokens",
];

async function handleLocalApi(req, res, url) {
  // Honor the dashboard's tz / tz_offset_minutes params so hourly/daily
  // buckets match the real backend (local-api.js / cloud edge funcs).
  // Without this, hour_start (always UTC) gets sliced as if it were local
  // time — e.g. UTC 06:00 lands in the "06:00" bucket for a Beijing user,
  // but should be 14:00 Beijing.
  const tzParam = String(url.searchParams.get("tz") || "").trim();
  const rawOffset = Number(url.searchParams.get("tz_offset_minutes"));
  const offsetMinutes = Number.isFinite(rawOffset) ? Math.trunc(rawOffset) : null;
  const zonedFormatter = tzParam
    ? (() => {
        try {
          return new Intl.DateTimeFormat("en-CA", {
            timeZone: tzParam,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
          });
        } catch (_e) {
          return null;
        }
      })()
    : null;
  function getZonedParts(iso) {
    if (!iso) return null;
    const dt = new Date(iso);
    if (!Number.isFinite(dt.getTime())) return null;
    if (zonedFormatter) {
      const acc = {};
      for (const p of zonedFormatter.formatToParts(dt)) {
        if (p.type && p.value) acc[p.type] = p.value;
      }
      const y = acc.year, m = acc.month, d = acc.day;
      const h = Number(acc.hour);
      const mi = Number(acc.minute);
      if (y && m && d && Number.isFinite(h) && Number.isFinite(mi)) {
        return { day: `${y}-${m}-${d}`, hour: h, minute: mi };
      }
    }
    const shifted = offsetMinutes != null
      ? new Date(dt.getTime() + offsetMinutes * 60000)
      : dt;
    const y = shifted.getUTCFullYear();
    const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
    const d = String(shifted.getUTCDate()).padStart(2, "0");
    return {
      day: `${y}-${m}-${d}`,
      hour: shifted.getUTCHours(),
      minute: shifted.getUTCMinutes(),
    };
  }
  const QUEUE_PATH = path.join(os.homedir(), ".tokentracker", "tracker", "queue.jsonl");

  function isLegacyInclusiveCodexRow(row) {
    if (!row || (row.source !== "codex" && row.source !== "every-code")) return false;
    const inputTokens = Number(row.input_tokens || 0);
    const cachedInputTokens = Number(row.cached_input_tokens || 0);
    const outputTokens = Number(row.output_tokens || 0);
    const totalTokens = Number(row.total_tokens || 0);
    if (!Number.isFinite(inputTokens) || !Number.isFinite(cachedInputTokens)) return false;
    if (cachedInputTokens <= 0 || inputTokens < cachedInputTokens) return false;
    return totalTokens === inputTokens + outputTokens;
  }

  function normalizeQueueRow(row) {
    if (!isLegacyInclusiveCodexRow(row)) return row;
    return {
      ...row,
      input_tokens: Number(row.input_tokens || 0) - Number(row.cached_input_tokens || 0),
    };
  }

  function readQueueData() {
    try {
      const raw = fs.readFileSync(QUEUE_PATH, "utf8");
      const lines = raw.split("\n").filter(line => line.trim());
      const parsed = lines.map(line => JSON.parse(line));
      // Deduplicate: each sync appends cumulative totals per bucket, so for
      // each (source, model, hour_start) keep only the latest (last) entry.
      const seen = new Map();
      for (const row of parsed) {
        const key = `${row.source || ""}|${row.model || ""}|${row.hour_start || ""}`;
        seen.set(key, normalizeQueueRow(row));
      }
      return Array.from(seen.values());
    } catch (error) {
      console.warn("[localDataApi] Failed to read queue.jsonl:", error.message);
      return [];
    }
  }

  function aggregateByDay(rows) {
    const byDay = new Map();
    for (const row of rows) {
      const hourStart = row.hour_start;
      if (!hourStart) continue;
      const parts = getZonedParts(hourStart);
      if (!parts) continue;
      const day = parts.day;
      if (!byDay.has(day)) {
        byDay.set(day, {
          day,
          total_tokens: 0,
          billable_total_tokens: 0,
          total_cost_usd: 0,
          input_tokens: 0,
          output_tokens: 0,
          cached_input_tokens: 0,
          cache_creation_input_tokens: 0,
          reasoning_output_tokens: 0,
          conversation_count: 0,
        });
      }
      const agg = byDay.get(day);
      agg.total_tokens += row.total_tokens || 0;
      agg.billable_total_tokens += row.total_tokens || 0;
      agg.total_cost_usd += computeRowCost(row);
      agg.input_tokens += row.input_tokens || 0;
      agg.output_tokens += row.output_tokens || 0;
      agg.cached_input_tokens += row.cached_input_tokens || 0;
      agg.cache_creation_input_tokens += row.cache_creation_input_tokens || 0;
      agg.reasoning_output_tokens += row.reasoning_output_tokens || 0;
      agg.conversation_count += row.conversation_count || 0;

      if (!agg.models) {
        agg.models = {};
      }
      const model = row.model || "unknown";
      agg.models[model] = (agg.models[model] || 0) + (row.total_tokens || 0);
    }
    return Array.from(byDay.values()).sort((a, b) => a.day.localeCompare(b.day));
  }

  const pathname = url.pathname;

  if (pathname === "/functions/tokentracker-local-sync") {
    if (String(req.method || "GET").toUpperCase() !== "POST") {
      res.statusCode = 405;
      res.setHeader("Allow", "POST");
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ ok: false, error: "Method Not Allowed" }));
      return true;
    }

    try {
      let body = {};
      try {
        body = await readJsonBodyVite(req);
      } catch {
        body = {};
      }
      const extraEnv = {};
      const drain = body.drain === true;
      const auto = body.auto === true && !drain;
      const background = auto && body.background === true;
      const allLocalSources = background && body.allLocalSources === true;
      if (typeof body.deviceToken === "string" && body.deviceToken.trim()) {
        extraEnv.TOKENTRACKER_DEVICE_TOKEN = body.deviceToken.trim();
      }
      if (typeof body.insforgeBaseUrl === "string" && /^https?:\/\//i.test(body.insforgeBaseUrl.trim())) {
        extraEnv.TOKENTRACKER_INSFORGE_BASE_URL = body.insforgeBaseUrl.trim();
      }
      const result = await runLocalSyncCommand(extraEnv, {
        drain,
        auto,
        background,
        allLocalSources,
      });
      try {
        const esmRequire = createRequire(import.meta.url);
        const { resetUsageLimitsCache } = esmRequire("../src/lib/usage-limits");
        resetUsageLimitsCache();
      } catch (_e) {
        // ignore
      }
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ ok: true, ...result }));
    } catch (error) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({
        ok: false,
        error: error?.message || "Local sync failed",
        code: error?.code ?? null,
        stdout: error?.stdout || "",
        stderr: error?.stderr || "",
      }));
    }
    return true;
  }

  // 处理 tokentracker-outcomes
  if (pathname === "/functions/tokentracker-outcomes") {
    const from = url.searchParams.get("from") || "";
    const to = url.searchParams.get("to") || "";
    try {
      const outcomesEnginePath = path.resolve(REPO_ROOT, "src/lib/outcomes-engine");
      const {
        readOutcomesData,
        resolveOutcomesPath,
        computeQualityPerDollar,
      } = __viteRequire(outcomesEnginePath);

      const outcomes = readOutcomesData(resolveOutcomesPath());
      if (!outcomes.length) {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ available: false, from, to, by_model: [], by_tool: [], totals: null }));
        return true;
      }

      const queueRows = readQueueData();
      const result = computeQualityPerDollar(queueRows, outcomes, { from, to });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ from, to, scope: null, excluded_sources: [], ...result }));
    } catch (e) {
      console.warn("[vite-mock] tokentracker-outcomes failed:", e?.message || e);
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: e?.message || "Unknown error" }));
    }
    return true;
  }

  // 处理 usage-summary
  if (pathname === "/functions/tokentracker-usage-summary") {
    const from = url.searchParams.get("from") || "";
    const to = url.searchParams.get("to") || "";
    const rows = readQueueData();
    const daily = aggregateByDay(rows).filter(d => d.day >= from && d.day <= to);
    const totals = daily.reduce((acc, row) => {
      acc.total_tokens += row.total_tokens;
      acc.billable_total_tokens += row.billable_total_tokens;
      acc.total_cost_usd += row.total_cost_usd || 0;
      acc.input_tokens += row.input_tokens;
      acc.output_tokens += row.output_tokens;
      acc.cached_input_tokens += row.cached_input_tokens;
      acc.cache_creation_input_tokens += row.cache_creation_input_tokens;
      acc.reasoning_output_tokens += row.reasoning_output_tokens;
      acc.conversation_count += row.conversation_count;
      return acc;
    }, {
      total_tokens: 0, billable_total_tokens: 0, total_cost_usd: 0, input_tokens: 0,
      output_tokens: 0, cached_input_tokens: 0, cache_creation_input_tokens: 0, reasoning_output_tokens: 0, conversation_count: 0,
    });
    const totalCost = totals.total_cost_usd;

    // 计算 rolling 统计数据（最近7天和30天）
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    const allDaily = aggregateByDay(rows);

    // 计算最近7天
    const last7Days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setUTCDate(d.getUTCDate() - i);
      const dayStr = d.toISOString().slice(0, 10);
      const dayData = allDaily.find(x => x.day === dayStr);
      if (dayData) last7Days.push(dayData);
    }
    const last7dTotals = last7Days.reduce((acc, row) => {
      acc.billable_total_tokens += row.billable_total_tokens;
      acc.conversation_count += row.conversation_count;
      return acc;
    }, { billable_total_tokens: 0, conversation_count: 0 });

    // 计算最近30天
    const last30Days = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(today);
      d.setUTCDate(d.getUTCDate() - i);
      const dayStr = d.toISOString().slice(0, 10);
      const dayData = allDaily.find(x => x.day === dayStr);
      if (dayData) last30Days.push(dayData);
    }
    const last30dTotals = last30Days.reduce((acc, row) => {
      acc.billable_total_tokens += row.billable_total_tokens;
      acc.conversation_count += row.conversation_count;
      return acc;
    }, { billable_total_tokens: 0, conversation_count: 0 });
    const avgPerActiveDay = last30Days.length > 0 ? Math.round(last30dTotals.billable_total_tokens / last30Days.length) : 0;

    // 计算 last_7d 和 last_30d 的日期范围
    const last7dFrom = new Date(today);
    last7dFrom.setUTCDate(last7dFrom.getUTCDate() - 6);
    const last30dFrom = new Date(today);
    last30dFrom.setUTCDate(last30dFrom.getUTCDate() - 29);

    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({
      from, to, days: daily.length,
      totals: { ...totals, total_cost_usd: totalCost.toFixed(6) },
      rolling: {
        last_7d: {
          from: last7dFrom.toISOString().slice(0, 10),
          to: todayStr,
          active_days: last7Days.length,
          totals: last7dTotals,
        },
        last_30d: {
          from: last30dFrom.toISOString().slice(0, 10),
          to: todayStr,
          active_days: last30Days.length,
          totals: last30dTotals,
          avg_per_active_day: avgPerActiveDay,
        },
      },
    }));
    return true;
  }

  // 处理 usage-daily
  if (pathname === "/functions/tokentracker-usage-daily") {
    const from = url.searchParams.get("from") || "";
    const to = url.searchParams.get("to") || "";
    const rows = readQueueData();
    const daily = aggregateByDay(rows).filter(d => d.day >= from && d.day <= to);
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ from, to, data: daily }));
    return true;
  }

  // 处理 usage-monthly
  if (pathname === "/functions/tokentracker-usage-monthly") {
    const from = url.searchParams.get("from") || "";
    const to = url.searchParams.get("to") || "";
    const rows = readQueueData();
    const byMonth = new Map();
    for (const row of rows) {
      if (!row.hour_start) continue;
      const parts = getZonedParts(row.hour_start);
      if (!parts) continue;
      const day = parts.day;
      if (day < from || day > to) continue;
      const month = day.slice(0, 7);
      if (!byMonth.has(month)) {
        byMonth.set(month, {
          month,
          total_tokens: 0,
          billable_total_tokens: 0,
          input_tokens: 0,
          output_tokens: 0,
          cached_input_tokens: 0,
          cache_creation_input_tokens: 0,
          reasoning_output_tokens: 0,
          conversation_count: 0,
          models: {},
        });
      }
      const agg = byMonth.get(month);
      agg.total_tokens += row.total_tokens || 0;
      agg.billable_total_tokens += row.billable_total_tokens ?? row.total_tokens ?? 0;
      agg.input_tokens += row.input_tokens || 0;
      agg.output_tokens += row.output_tokens || 0;
      agg.cached_input_tokens += row.cached_input_tokens || 0;
      agg.cache_creation_input_tokens += row.cache_creation_input_tokens || 0;
      agg.reasoning_output_tokens += row.reasoning_output_tokens || 0;
      agg.conversation_count += row.conversation_count || 0;

      const model = row.model || "unknown";
      agg.models[model] = (agg.models[model] || 0) + (row.total_tokens || 0);
    }
    const data = Array.from(byMonth.values()).sort((a, b) => a.month.localeCompare(b.month));
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ from, to, data }));
    return true;
  }

  // 处理 usage-hourly
  if (pathname === "/functions/tokentracker-usage-hourly") {
    const day = url.searchParams.get("day") || new Date().toISOString().slice(0, 10);
    const rows = readQueueData();
    const hourlyData = [];
    for (let i = 0; i < 24; i++) {
      const hourStr = String(i).padStart(2, "0");
      hourlyData.push({
        hour: hourStr,
        total_tokens: 0,
        billable_total_tokens: 0,
        input_tokens: 0,
        output_tokens: 0,
        cached_input_tokens: 0,
        cache_creation_input_tokens: 0,
        reasoning_output_tokens: 0,
        conversation_count: 0,
        models: {},
      });
    }

    for (const row of rows) {
      if (!row.hour_start) continue;
      const parts = getZonedParts(row.hour_start);
      if (!parts) continue;
      if (parts.day !== day) continue;
      const hourIdx = parts.hour;
      if (hourIdx >= 0 && hourIdx < 24) {
        const agg = hourlyData[hourIdx];
        agg.total_tokens += row.total_tokens || 0;
        agg.billable_total_tokens += row.billable_total_tokens ?? row.total_tokens ?? 0;
        agg.input_tokens += row.input_tokens || 0;
        agg.output_tokens += row.output_tokens || 0;
        agg.cached_input_tokens += row.cached_input_tokens || 0;
        agg.cache_creation_input_tokens += row.cache_creation_input_tokens || 0;
        agg.reasoning_output_tokens += row.reasoning_output_tokens || 0;
        agg.conversation_count += row.conversation_count || 0;

        const model = row.model || "unknown";
        agg.models[model] = (agg.models[model] || 0) + (row.total_tokens || 0);
      }
    }

    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ day, data: hourlyData }));
    return true;
  }


  // 处理 usage-heatmap
  if (pathname === "/functions/tokentracker-usage-heatmap") {
    const weeks = parseInt(url.searchParams.get("weeks") || "52", 10);
    const rows = readQueueData();
    const daily = aggregateByDay(rows);
    const today = new Date();
    const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - weeks * 7 + 1);
    const from = start.toISOString().slice(0, 10);
    const to = end.toISOString().slice(0, 10);
    const byDay = new Map(daily.map(d => [d.day, d]));
    const cells = [];
    const cursor = new Date(start);

    // 先收集所有有数据的天，计算 level 阈值
    const allValues = daily.map(d => d.billable_total_tokens).filter(v => v > 0).sort((a, b) => a - b);
    const maxValue = allValues.length > 0 ? allValues[allValues.length - 1] : 0;

    // 根据最大值计算 level (0-4)
    const calcLevel = (value) => {
      if (value <= 0) return 0;
      if (maxValue === 0) return 1;
      const ratio = value / maxValue;
      if (ratio <= 0.25) return 1;
      if (ratio <= 0.5) return 2;
      if (ratio <= 0.75) return 3;
      return 4;
    };

    while (cursor <= end) {
      const day = cursor.toISOString().slice(0, 10);
      const data = byDay.get(day);
      const billable = data?.billable_total_tokens || 0;
      cells.push({
        day,
        total_tokens: data?.total_tokens || 0,
        billable_total_tokens: billable,
        level: calcLevel(billable),
        models: data?.models || null,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    const activeDays = cells.filter(c => c.billable_total_tokens > 0).length;
    // 转为 weeks 二维数组（每 7 天一组），与 local-api.js 格式一致
    const weeksArr = [];
    for (let i = 0; i < cells.length; i += 7) {
      weeksArr.push(cells.slice(i, i + 7));
    }
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ from, to, week_starts_on: "sun", active_days: activeDays, streak_days: 0, weeks: weeksArr }));
    return true;
  }

  // 处理 usage-model-breakdown
  if (pathname === "/functions/tokentracker-usage-model-breakdown") {
    const from = url.searchParams.get("from") || "";
    const to = url.searchParams.get("to") || "";
    const rows = readQueueData();

    // 过滤日期范围
    const filteredRows = rows.filter(row => {
      if (!row.hour_start) return false;
      const parts = getZonedParts(row.hour_start);
      if (!parts) return false;
      return parts.day >= from && parts.day <= to;
    });

    const bySource = new Map();

    // 先按 source 和 model 分组统计
    for (const row of filteredRows) {
      const source = row.source || "unknown";
      const modelName = row.model || "unknown";

      if (!bySource.has(source)) {
        bySource.set(source, {
          source,
          totals: { total_tokens: 0, billable_total_tokens: 0, input_tokens: 0, output_tokens: 0, cached_input_tokens: 0, cache_creation_input_tokens: 0, reasoning_output_tokens: 0, total_cost_usd: "0" },
          models: new Map()
        });
      }
      const sourceAgg = bySource.get(source);

      // 累加 source 总计
      sourceAgg.totals.total_tokens += row.total_tokens || 0;
      sourceAgg.totals.billable_total_tokens += row.total_tokens || 0;
      sourceAgg.totals.input_tokens += row.input_tokens || 0;
      sourceAgg.totals.output_tokens += row.output_tokens || 0;
      sourceAgg.totals.cached_input_tokens += row.cached_input_tokens || 0;
      sourceAgg.totals.cache_creation_input_tokens += row.cache_creation_input_tokens || 0;
      sourceAgg.totals.reasoning_output_tokens += row.reasoning_output_tokens || 0;

      // 按 model 分组
      if (!sourceAgg.models.has(modelName)) {
        sourceAgg.models.set(modelName, {
          model: modelName,
          model_id: modelName,
          totals: { total_tokens: 0, billable_total_tokens: 0, input_tokens: 0, output_tokens: 0, cached_input_tokens: 0, cache_creation_input_tokens: 0, reasoning_output_tokens: 0, total_cost_usd: "0" }
        });
      }
      const modelAgg = sourceAgg.models.get(modelName);
      modelAgg.totals.total_tokens += row.total_tokens || 0;
      modelAgg.totals.billable_total_tokens += row.total_tokens || 0;
      modelAgg.totals.input_tokens += row.input_tokens || 0;
      modelAgg.totals.output_tokens += row.output_tokens || 0;
      modelAgg.totals.cached_input_tokens += row.cached_input_tokens || 0;
      modelAgg.totals.cache_creation_input_tokens += row.cache_creation_input_tokens || 0;
      modelAgg.totals.reasoning_output_tokens += row.reasoning_output_tokens || 0;
      modelAgg.totals.total_cost_usd = Number(modelAgg.totals.total_cost_usd || 0)
        + (Number(row.total_cost_usd) || 0);
      const tierCosts = computeRowTierCosts(row);
      modelAgg.totals.priority_cost_usd = Number(modelAgg.totals.priority_cost_usd || 0) + tierCosts.priority;
      modelAgg.totals.ultrafast_cost_usd = Number(modelAgg.totals.ultrafast_cost_usd || 0) + tierCosts.ultrafast;
      for (const prefix of SPEED_TIER_SUBSET_PREFIXES) {
        for (const field of SPEED_TIER_SUBSET_TOKEN_FIELDS) {
          const key = `${prefix}${field}`;
          modelAgg.totals[key] = (modelAgg.totals[key] || 0) + (Number(row[key]) || 0);
        }
      }
    }

    // 转换为最终格式
    const sources = Array.from(bySource.values()).map(s => {
      s.models = Array.from(s.models.values()).map(m => {
        const cost = computeRowCost({
          ...m.totals,
          model: m.model,
          source: s.source,
        });
        return {
          ...m,
          totals: {
            ...m.totals,
            total_cost_usd: cost.toFixed(6),
            priority_cost_usd: Number(m.totals.priority_cost_usd || 0).toFixed(6),
            ultrafast_cost_usd: Number(m.totals.ultrafast_cost_usd || 0).toFixed(6),
          },
        };
      }).sort((a, b) => b.totals.total_tokens - a.totals.total_tokens);
      const sourceCost = s.models.reduce((sum, m) => sum + Number(m.totals.total_cost_usd), 0);
      s.totals.total_cost_usd = sourceCost.toFixed(6);
      return s;
    });

    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({
      from, to, days: 0, sources,
      pricing: { model: "default", pricing_mode: "add", source: "default", effective_from: new Date().toISOString().slice(0, 10), rates_per_million_usd: { input: "1.750000", cached_input: "0.175000", output: "14.000000", reasoning_output: "14.000000" } },
    }));
    return true;
  }

  // 处理 usage-category-breakdown — Claude Code only
  // Reuse the CLI's claude-categorizer module so dev server returns the
  // same shape as the production endpoint.
  if (pathname === "/functions/tokentracker-usage-category-breakdown") {
    const from = url.searchParams.get("from") || "";
    const to = url.searchParams.get("to") || "";
    const requestedSource = (url.searchParams.get("source") || "claude").trim().toLowerCase();
    try {
      const categorizerPath = path.join(ROOT_DIR, "..", "src", "lib", "claude-categorizer");
      // Bust the require cache so dev edits to the categorizer module
      // surface without restarting the vite server.
      const resolved = __viteRequire.resolve(categorizerPath);
      delete __viteRequire.cache[resolved];
      const { computeClaudeCategoryBreakdown, unsupportedSourcePayload } = __viteRequire(categorizerPath);
      if (requestedSource !== "claude") {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ from, to, ...unsupportedSourcePayload(requestedSource) }));
        return true;
      }
      const result = await computeClaudeCategoryBreakdown({ from, to, projectDir: process.cwd() });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ from, to, ...result }));
    } catch (e) {
      console.warn("[vite-mock] usage-category-breakdown failed:", e?.message || e);
      res.statusCode = 500;
      res.end(JSON.stringify({ error: e?.message || "compute_failed" }));
    }
    return true;
  }


  // 处理 usage-limits
  if (pathname === "/functions/tokentracker-usage-limits") {
    try {
      const esmRequire = createRequire(import.meta.url);
      const { getUsageLimits, resetUsageLimitsCache, publicUsageLimitsSnapshot } = esmRequire("../src/lib/usage-limits");
      const forceRefresh = url.searchParams.get("refresh");
      if (forceRefresh === "1" || forceRefresh === "true") {
        resetUsageLimitsCache();
      }
      const data = await getUsageLimits({
        home: os.homedir(),
        env: process.env,
        platform: process.platform,
      });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(publicUsageLimitsSnapshot(data)));
    } catch (e) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: e?.message || "Unknown error" }));
    }
    return true;
  }

  // 处理 reset-radar（零凭证公共源 + 本机只读两阶段验证）
  if (pathname === "/functions/tokentracker-reset-radar") {
    try {
      const esmRequire = createRequire(import.meta.url);
      const { getLocalResetRadar } = esmRequire("../src/lib/reset-radar");
      const { getUsageLimits, publicUsageLimitsSnapshot } = esmRequire("../src/lib/usage-limits");
      const forceRefresh = url.searchParams.get("refresh") === "1" || url.searchParams.get("refresh") === "true";
      const trackerDir = path.join(os.homedir(), ".tokentracker", "tracker");

      let timeoutId;
      const currentLimits = await Promise.race([
        getUsageLimits({
          home: os.homedir(),
          trackerDir,
          env: process.env,
          platform: process.platform,
          forceRefresh: false,
          devinEnabled: false,
          allowCustomCredits: false,
        })
          .then((limitsData) => publicUsageLimitsSnapshot(limitsData))
          .catch(() => null),
        new Promise((resolve) => {
          timeoutId = setTimeout(() => resolve(null), 250);
        }),
      ]).finally(() => {
        clearTimeout(timeoutId);
      });

      const data = await getLocalResetRadar({
        trackerDir,
        currentLimits,
        forceRefresh,
      });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(data));
    } catch (e) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: e?.message || "Unknown error" }));
    }
    return true;
  }

  // 处理 user-status
  if (pathname === "/functions/tokentracker-user-status") {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({
      user_id: "local-user", email: "local@localhost", name: "Local User", is_public: false,
      created_at: new Date().toISOString(),
      pro: { active: true, sources: ["local"], expires_at: null, partial: false, as_of: new Date().toISOString() },
    }));
    return true;
  }

  return null;
}

async function proxyToLocalCli(req, res) {
  const target = `http://127.0.0.1:7680${req.url}`;
  const headers = { ...req.headers };
  delete headers.host;
  delete headers.connection;
  const init = { method: req.method, headers };
  if (req.method && !["GET", "HEAD"].includes(req.method.toUpperCase())) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    init.body = Buffer.concat(chunks);
  }
  try {
    const upstream = await fetch(target, init);
    res.statusCode = upstream.status;
    upstream.headers.forEach((value, key) => {
      if (key === "content-encoding" || key === "content-length") return;
      res.setHeader(key, value);
    });
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.end(buf);
  } catch (error) {
    res.statusCode = 502;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({
      error: `Local CLI not reachable on :7680 — start it with: node bin/tracker.js serve --no-sync --no-open`,
      detail: String(error?.message || error),
    }));
  }
}

function localDataApiPlugin() {
  // Match bin/tracker.js. A dev server must not flip an official Cloudflare
  // session back to the legacy origin and reset its cookies and upload cursor.
  process.env.TOKENTRACKER_SESSION_MIGRATION ??= "1";
  // Pet packages are implemented in the current checkout's local API. Do not
  // proxy these routes to :7680: a developer may have an older packaged app
  // running there, which would make the import UI silently disappear even
  // though the source tree already supports the feature.
  const esmRequire = createRequire(import.meta.url);
  // Vite config reloads reuse the same node process, so the CJS require
  // cache would otherwise keep serving the local-api module loaded at the
  // first startup — evict it so a config reload picks up edits to
  // local-api.js ITSELF. Session insights is loaded lazily by that module,
  // so evict its derived-metrics scanner too; otherwise a dashboard refresh
  // can keep serving stale edit-turn, provider/model, retry, and incremental
  // scan behavior until Vite restarts.
  // NOTE: editing src/lib/*.js alone does NOT hot-reload here (those files are
  // outside dashboard's module graph). Only a Vite config reload / full restart
  // re-runs this eviction — e.g. the Sessions browser title (ai-title /
  // thread_name) and fragment merging will keep serving stale data until then.
  for (const modulePath of ["../src/lib/local-api", "../src/lib/session-analytics"]) {
    try {
      delete esmRequire.cache[esmRequire.resolve(modulePath)];
    } catch {
      // fresh process — nothing cached yet
    }
  }
  const { createLocalApiHandler, resolveQueuePath } = esmRequire("../src/lib/local-api");
  const handleRepoLocalApi = createLocalApiHandler({ queuePath: resolveQueuePath() });

  return {
    name: "tokentracker-local-data-api",
    configureServer(server) {
      // 添加中间件到最前面，拦截所有请求
      server.middlewares.use((req, res, next) => {
        if (typeof req.url !== "string") {
          next();
          return;
        }
        const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
        const isRepoPetApi = url.pathname === "/api/local-auth"
          || url.pathname === "/functions/tokentracker-pets"
          // The subscription store schema/shape evolves with this checkout
          // (cycle field, corrupt-store backups); a stale packaged app on
          // :7680 would 404 the Limits-page subscription UI in dev mode.
          || url.pathname === "/functions/tokentracker-subscription-manager"
          || url.pathname === "/api/pets/import"
          || url.pathname.startsWith("/api/pets/local/")
          || url.pathname.startsWith("/api/pets/codex/");
        // Project usage also runs against the current checkout (not :7680):
        // the endpoints evolve with the dashboard UI, and a stale packaged
        // app on :7680 would 404 the drill-down modal.
        const isRepoProjectUsageApi =
          url.pathname === "/functions/tokentracker-project-usage-summary"
          || url.pathname === "/functions/tokentracker-project-usage-detail"
          // Achievements ship with this checkout too — a stale packaged app
          // on :7680 would 404 the local badges.
          || url.pathname === "/functions/tokentracker-achievements";
        // Session efficiency, context health, and automatic Git outcomes are
        // implemented together in this checkout. Keep them on the same code
        // version as the dashboard; an older app listening on :7680 does not
        // know these routes and would otherwise make their cards disappear.
        const isRepoSessionAnalyticsApi =
          url.pathname === "/functions/tokentracker-session-insights"
          || url.pathname === "/functions/tokentracker-context-health"
          || url.pathname === "/functions/tokentracker-outcomes"
          // The metadata-only session browser lives in this checkout's
          // local-api.js (it needs the raw session id + local project path to
          // build resume commands). Keep it off :7680 so a stale packaged app
          // there does not 404 the Sessions page.
          || url.pathname === "/functions/tokentracker-sessions";
        // Skills inventory evolves with both the dashboard and skills-manager.
        // Serve the checkout implementation so a stale packaged desktop app (or
        // Windows DoSvc occupying :7680) cannot hide newly supported tool roots.
        const isRepoSkillsApi = url.pathname === "/functions/tokentracker-skills";
        // DeepSeek/OpenCode statuses are proxied by this checkout's local API
        // (no public JSON/CORS upstream), so serve them from the current
        // source in dev too.
        const isRepoProviderStatusApi =
          url.pathname === "/api/deepseek-status" || url.pathname === "/api/opencode-status";
        if (isRepoPetApi || isRepoProjectUsageApi || isRepoSessionAnalyticsApi || isRepoSkillsApi || isRepoProviderStatusApi) {
          Promise.resolve(handleRepoLocalApi(req, res, url))
            .then((handled) => { if (!handled) next(); })
            .catch(next);
          return;
        }
        if (req.url.startsWith("/functions/")) {
          Promise.resolve(handleLocalApi(req, res, url))
            .then((handled) => {
              if (handled) return;
              // Mock 没识别的 endpoint → 转发到仓库 CLI（7680）
              return proxyToLocalCli(req, res);
            })
            .catch(next);
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, ROOT_DIR, "VITE_");
  const siteOrigin = resolveSiteOrigin(env.VITE_TOKENTRACKER_SITE_URL || process.env.VITE_TOKENTRACKER_SITE_URL);
  const backendConfiguration = validateInsforgeBuildEnv(env);
  if (backendConfiguration.errorCode)
    throw new Error(`InsForge frontend configuration rejected: ${backendConfiguration.errorCode}. Values were not logged.`);
  const fallbackVersion = loadAppVersion();
  const define = {};

  if (!env.VITE_APP_VERSION && fallbackVersion) {
    define["import.meta.env.VITE_APP_VERSION"] = JSON.stringify(fallbackVersion);
  }
  // The package's own version is the original project's number. A build may
  // carry a different one through VITE_APP_VERSION (this fork numbers its own
  // releases); the About page shows both so nobody has to guess which is which.
  if (fallbackVersion) {
    define["import.meta.env.VITE_UPSTREAM_VERSION"] = JSON.stringify(fallbackVersion);
  }
  // Vercel's analytics and speed-insights beacons ask for /_vercel/*/script.js,
  // which only a Vercel deployment serves; from any other host (the desktop
  // app, this fork's own site) the request returns the page's HTML instead.
  // Vercel sets VERCEL=1 while building there, and only then are they loaded.
  define["import.meta.env.VITE_VERCEL_DEPLOYMENT"] = JSON.stringify(process.env.VERCEL === "1" ? "1" : "");

  // Build inputs. The Windows and Linux apps' floating-pet page (pet.html) is an
  // OPT-IN extra entry, enabled only when TOKENTRACKER_BUILD_PET=1 (set by the
  // Windows and Linux builds). Adding a rollup entry reshuffles shared chunks, so keeping it
  // off by default makes the macOS + web builds byte-identical to a no-pet build —
  // this matters because this project has a history of chunk-split changes subtly
  // breaking the native OAuth callback (see CLAUDE.md). macOS never loads pet.html.
  const rollupInput = {
    main: path.resolve(ROOT_DIR, "index.html"),
    share: path.resolve(ROOT_DIR, "share.html"),
  };
  if (process.env.TOKENTRACKER_BUILD_PET === "1") {
    rollupInput.pet = path.resolve(ROOT_DIR, "pet.html");
    rollupInput.quota = path.resolve(ROOT_DIR, "quota.html");
  }

  return {
    resolve: {
      alias: {
        "@/components/liquid-glass": path.join(ROOT_DIR, "vendor/components/liquid-glass"),
        "@": path.join(ROOT_DIR, "src"),
      },
    },
    plugins: [
      glassShaderSources(),
      copyRegistryPlugin(),
      wrappedRuntimePlugin(),
      {
        name: "tokentracker-third-party-notices",
        apply: "build",
        generateBundle() {
          // dist is shared by the web deployment, npm package and all desktop
          // EmbeddedServer bundles, so licenses travel with the shipped code.
          this.emitFile({ type: "asset", fileName: "THIRD_PARTY_NOTICES.txt",
            source: fs.readFileSync(path.join(REPO_ROOT, "THIRD_PARTY_NOTICES.md"), "utf8") });
        },
      },
      react(),
      richLinkMetaPlugin(siteOrigin),
      routeSeoPagesPlugin(siteOrigin),
      instancePublicFilesPlugin(siteOrigin),
      ...(command === "serve" ? [localDataApiPlugin()] : []),
    ],
    ...(Object.keys(define).length ? { define } : {}),
    build: {
      rollupOptions: {
        input: rollupInput,
      },
    },
    server: {
      port: 5173,
      // Prefer 5173 for local CLI integration, but don't fail if already in use.
      strictPort: false,
      // 确保 API 请求不被 SPA fallback 处理
      historyApiFallback: {
        rewrites: [
          { from: /^\/functions\/.*$/, to: (ctx) => ctx.parsedUrl.pathname }
        ]
      },
      // 代理 InsForge auth/functions 请求到云端，避免跨域 cookie 问题
      proxy: (() => {
        const proxies = {
          // IP-check page proxies ip.net.coffee API + assets. Without this,
          // 5173 dev mode shows "无数据" because trust score / geoip endpoints
          // are not part of the Vite mock — they live on ip.net.coffee.
          "/proxy/ipcheck": {
            target: "https://ip.net.coffee",
            changeOrigin: true,
            secure: true,
            rewrite: (p) => p.replace(/^\/proxy\/ipcheck/, ""),
          },
        };
        // Match the frontend's validated configuration, including its official
        // default. Otherwise the SDK receives SPA HTML as a successful config.
        proxies["/api/auth"] = {
          target: backendConfiguration.baseUrl,
          changeOrigin: true,
          secure: true,
          // Host-only cookies work on both localhost and 127.0.0.1.
          cookieDomainRewrite: "",
        };
        return proxies;
      })(),
    },
  };
});
