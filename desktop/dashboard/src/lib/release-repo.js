// Where this build's releases live. The fork's build sets VITE_RELEASE_REPO
// (LceAn/TokenTracker); an unmarked build keeps upstream's repository, which is
// where its own releases are. The one address everything that points at the
// project's releases comes from.
export const RELEASE_REPO = import.meta.env.VITE_RELEASE_REPO || "xiufengsun/TokenTracker";
export const RELEASES_URL = `https://github.com/${RELEASE_REPO}/releases`;
export const REPO_URL = `https://github.com/${RELEASE_REPO}`;
