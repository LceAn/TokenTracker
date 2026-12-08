import { getInsforgeRemoteUrl } from "./insforge-config";
import { ISSUES_URL, LATEST_RELEASE_URL, REPO_URL, UPSTREAM_REPO_URL } from "./release-repo";

// This fork's repository — source, releases and issues — and the original
// project's, for the "thanks to upstream" links. Both live in release-repo.js;
// every link to this project is derived from them.
export { REPO_URL, ISSUES_URL, UPSTREAM_REPO_URL };

/**
 * Origin of the site this build is served from.
 *
 * Build-time `VITE_TOKENTRACKER_SITE_URL` wins so a self-hosted deployment can
 * bake its own domain into absolute links (canonicals, share URLs, legal
 * pages). Otherwise the runtime origin is used, except on loopback — the
 * desktop app serves the dashboard from 127.0.0.1, where a "share" link has to
 * leave the machine, so it goes to the site the app's server names for the
 * server in use and, failing that, to the fork's hosted instance.
 */
const FALLBACK_SITE_ORIGIN = "https://token.lcean.com";
const FORK_HOSTED_BACKEND_ORIGIN = "https://token-api.lcean.com";

// The desktop app serves this dashboard from loopback, so `location.origin`
// cannot be shared. The share link has to point at the site that owns the
// data, which is the dashboard belonging to the selected backend. This is the
// mapping for when the app's server did not name it; a server missing from it
// falls back to the fork's hosted instance.
const DASHBOARD_ORIGIN_BY_BACKEND: Record<string, string> = {
  [FORK_HOSTED_BACKEND_ORIGIN]: "https://token.lcean.com",
  "https://api.tokentracker.cc": "https://www.tokentracker.cc",
  "https://srctyff5.us-east.insforge.app": "https://www.tokentracker.cc",
};

// The backend of this fork's hosted instance. An account on it is the
// maintainer's to recover.
export const FORK_HOSTED_BACKEND_HOST = new URL(FORK_HOSTED_BACKEND_ORIGIN).host;

function configuredSiteOrigin() {
  const env = typeof import.meta !== "undefined" ? import.meta.env : undefined;
  const value = env?.VITE_TOKENTRACKER_SITE_URL;
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

export function isLoopbackOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
  } catch {
    return false;
  }
}

export function siteOrigin(): string {
  const configured = configuredSiteOrigin();
  if (configured) return configured.replace(/\/+$/, "");
  if (typeof window !== "undefined" && window.location?.origin) {
    const origin = window.location.origin;
    if (!isLoopbackOrigin(origin)) return origin.replace(/\/+$/, "");
  }
  // The desktop app's own server says which site goes with the server in use:
  // an instance this fork runs by where its web page is, and a self-hosted
  // deployment by its own address. It is asked first, as it knows.
  const named = typeof window === "undefined" ? undefined : window.__TOKENTRACKER_RUNTIME_CONFIG__?.dashboardUrl;
  if (typeof named === "string" && named.trim()) {
    try {
      return new URL(named.trim()).origin;
    } catch {
      /* Not an address: the mapping below still knows the usual servers. */
    }
  }
  try {
    const mapped = DASHBOARD_ORIGIN_BY_BACKEND[getInsforgeRemoteUrl()];
    if (mapped) return mapped;
  } catch {
    /* Unreadable configuration falls back to the hosted instance. */
  }
  return FALLBACK_SITE_ORIGIN;
}

export function siteHost(): string {
  try {
    return new URL(siteOrigin()).host;
  } catch {
    return new URL(FALLBACK_SITE_ORIGIN).host;
  }
}

/** Absolute URL on this site, for links that leave the app (share, profile). */
export function siteUrl(pathname: string): string {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return `${siteOrigin()}${path}`;
}

// Status page of the official hosted service. The fork has none of its own, so
// this stays only where the official cloud is still a selectable backend (the
// desktop app's settings footer). Public pages of the fork's own instance must
// not link to it.
export const STATUSPAGE_URL = "https://tokentracker.statuspage.io/";

export const PRIVACY_URL = "/privacy.html";
export const TERMS_URL = "/terms.html";

// Releases page lists every asset (used for the "other platforms" link and as
// the fallback when we can't detect the OS).
export const RELEASES_URL = LATEST_RELEASE_URL;
// Stable, version-less asset names so these deep links survive version bumps.
// The fork's release workflow uploads the same names as upstream, so switching
// REPO_URL is enough to move every download button off the official releases.
export const MAC_DMG_URL = `${RELEASES_URL}/download/TokenTrackerBar.dmg`;
export const WIN_SETUP_URL = `${RELEASES_URL}/download/TokenTracker-Setup.exe`;

/**
 * 仪表盘/用量等：本地 localhost 一律用空字符串（相对路径走 CLI 内置 API），不访问云端。
 */
export function getBackendBaseUrl() {
  const isLocalhost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
  if (isLocalhost) return "";

  // Non-localhost: dashboard usage data comes from the configured cloud
  // instance. Delegate to getInsforgeRemoteUrl so the configured fallback
  // applies when VITE_* env wasn't injected at build time — otherwise this
  // returned "" and usage API calls hit the static host (no edge functions
  // there) → 404 → an empty dashboard after login.
  return getInsforgeRemoteUrl();
}

/**
 * 排行榜专用：`tokentracker-leaderboard`、公开可见性等 InsForge Edge Functions。
 * 与 `getInsforgeBaseUrl()` 相同；在 localhost 只要配置了 `VITE_INSFORGE_BASE_URL` 仍会请求云端。
 */
export function getLeaderboardBaseUrl() {
  return getInsforgeRemoteUrl();
}
