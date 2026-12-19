// Where this build's project lives — its source, its releases and its issues
// — and the one address every "this project" link is derived from: the star
// pills, the download links, the About pages of the apps, the feedback links.
// The fork's own repository, unless the build names another (an upstream-style
// build names the upstream repository through VITE_RELEASE_REPO). The original
// project is credited with a link of its own, UPSTREAM_REPO_URL, and keeps its
// service and documentation links where they are.
export const RELEASE_REPO = import.meta.env.VITE_RELEASE_REPO || "LceAn/TokenTracker";
export const REPO_URL = `https://github.com/${RELEASE_REPO}`;
export const RELEASES_URL = `${REPO_URL}/releases`;
export const LATEST_RELEASE_URL = `${RELEASES_URL}/latest`;
export const ISSUES_URL = `${REPO_URL}/issues`;
export const UPSTREAM_REPO_URL = "https://github.com/xiufengsun/TokenTracker";

// The fork's hosted instance, and the public page that says what the fork
// adds and how the three ways of running it compare. Fixed addresses of the
// fork's own, wherever the app in hand points — a reader on the official
// cloud, or on an instance of their own, is sent to the fork's page for this.
export const FORK_SITE_URL = "https://token.lcean.com";
export const FEATURES_URL = `${FORK_SITE_URL}/features`;
export const THEMES_URL = `${FORK_SITE_URL}/themes`;

// The project's own notes, as the public pages' footers link them.
export const CHANGELOG_URL = `${REPO_URL}/blob/main/CHANGELOG.md`;
export const ROADMAP_URL = `${REPO_URL}/blob/main/ROADMAP.md`;

// The original project's own site: where the third way of running it, its cloud, is had.
export const OFFICIAL_SITE_URL = "https://www.tokentracker.cc";
