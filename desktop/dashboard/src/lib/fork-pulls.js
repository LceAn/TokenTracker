// What this fork has proposed to the original project, as far as it has been
// written down. The page fetches the live list from GitHub and prefers it;
// this list is what shows when GitHub cannot be reached, so the page is never
// empty and a reader can still see the history.
//
// Titles are the pull request titles themselves — they come from the project's
// own history, not from the copy registry, so they stay in the language they
// were written in.

// The original project's repository, where these pull requests live.
export const UPSTREAM_PULLS_REPO = "xiufengsun/TokenTracker";

export const FORK_OWNER = "LceAn";

function entry(number, title, state, createdAt) {
  return {
    number,
    title,
    state,
    createdAt,
    url: `https://github.com/${UPSTREAM_PULLS_REPO}/pull/${number}`,
  };
}

// Newest first. `merged` covers a closed pull request that was merged; `closed`
// is one that was closed without merging.
export const FORK_PULLS_HISTORY = [
  entry(1197, "fix(session-analytics): keep the backend each pi turn was routed through", "closed", "2026-11-29"),
  entry(1196, "fix(cursor): say when the usage export cannot be read", "closed", "2026-11-29"),
  entry(1195, "fix(antigravity): read T3 Code's own T3CODE_HOME when finding Antigravity profiles", "merged", "2026-11-29"),
  entry(1087, "feat(sessions): browse pi (@mariozechner/pi-coding-agent) sessions", "closed", "2026-11-09"),
  entry(1086, "feat(settings): show the active server's health on the instance card", "merged", "2026-11-09"),
  entry(1085, "feat(settings): confirm a server switch that signs the user out", "merged", "2026-11-09"),
  entry(1084, "feat(settings): test a self-hosted server before switching to it", "merged", "2026-11-09"),
  entry(1082, "feat(settings): switch the cloud target to a self-hosted server from Settings > Cloud", "merged", "2026-11-09"),
  entry(1081, "feat(settings): add an About section with project intro and contributors", "closed", "2026-11-09"),
  entry(1079, "fix(settings): keep the cloud type scale inside the cloud panel so the page title matches other sections", "closed", "2026-11-09"),
  entry(615, "fix(windows): re-check for updates periodically while the tray is resident", "merged", "2026-09-11"),
  entry(601, "refactor(settings): split token number units into a dedicated row", "merged", "2026-09-09"),
  entry(596, "feat(dashboard): add Chinese Wan/Yi token number display option", "merged", "2026-09-08"),
  entry(583, "feat(dashboard): show period date range and cross-month week hint", "merged", "2026-09-05"),
  entry(582, "fix(sync): preserve ZCode history that repairs cannot re-replicate", "closed", "2026-09-05"),
  entry(545, "fix: preserve ZCode history before native usage", "merged", "2026-08-30"),
  entry(543, "refactor(settings): clarify categories and navigation", "merged", "2026-08-30"),
  entry(541, "fix(usage): merge case-insensitive trend model segments", "merged", "2026-08-30"),
  entry(540, "fix(windows): recover host failures and reuse dashboard WebView2", "merged", "2026-08-30"),
  entry(514, "fix: reset responsive drawer and manage modal focus", "merged", "2026-08-25"),
  entry(353, "fix(i18n): complete Chinese UI localization", "merged", "2026-07-22"),
  entry(350, "feat: add model usage leaderboard", "closed", "2026-07-21"),
  entry(349, "feat: show and sync complete Skills inventories", "merged", "2026-07-21"),
  entry(348, "fix: localize usage trend dates and times", "merged", "2026-07-21"),
  entry(347, "feat: redesign app sidebar and surface desktop updates", "closed", "2026-07-21"),
  entry(345, "feat: add category navigation to settings", "merged", "2026-07-21"),
  entry(343, "feat: show readable current device names", "merged", "2026-07-20"),
  entry(341, "feat: add combined all-model usage ranking", "merged", "2026-07-20"),
  entry(340, "fix: make leaderboard update time readable", "merged", "2026-07-20"),
  entry(339, "fix: recover cloud sync from leaked test config", "merged", "2026-07-20"),
  entry(338, "fix: refresh daily usage and clarify trend estimates", "merged", "2026-07-20"),
  entry(337, "fix: prevent dashboard stats overlap on narrow Mac windows", "merged", "2026-07-19"),
  entry(335, "fix: prevent stale leaderboard snapshots", "merged", "2026-07-19"),
  entry(333, "fix: split Pi usage by provider", "merged", "2026-07-19"),
  entry(328, "fix(i18n): label profile start date correctly", "merged", "2026-07-18"),
];

// The kind of change a pull request is, read from the conventional-commit
// prefix of its title. Anything unrecognised counts as other.
const KIND_PATTERNS = [
  { id: "feature", test: /^feat(?:\(|:|!)/ },
  { id: "fix", test: /^fix(?:\(|:|!)/ },
  { id: "docs", test: /^docs(?:\(|:|!)/ },
  { id: "chore", test: /^(?:chore|refactor|test|ci|build|perf|style)(?:\(|:|!)/ },
];

export function pullKind(title) {
  const value = String(title || "");
  const hit = KIND_PATTERNS.find((entry) => entry.test.test(value));
  return hit ? hit.id : "other";
}

// The part of the title after the prefix, which is what a reader wants, and
// the scope it names (`settings`, `sessions`), which says where it lands.
export function pullSubject(title) {
  return String(title || "").replace(/^\w+(?:\([^)]*\))?!?:\s*/, "").trim();
}

export function pullScope(title) {
  const match = /^\w+\(([^)]*)\)/.exec(String(title || ""));
  return match ? match[1].trim() : "";
}

export function countPulls(pulls) {
  const counts = { total: pulls.length, merged: 0, open: 0, closed: 0 };
  for (const pull of pulls) {
    if (pull.state === "merged") counts.merged += 1;
    else if (pull.state === "closed") counts.closed += 1;
    else counts.open += 1;
  }
  return counts;
}
