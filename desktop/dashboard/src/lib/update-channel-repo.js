// Reads the name of a GitHub repository as a user types it, for the custom
// update channel. Mirrors UpdateChannel.TryNormalizeCustomRepo in the Windows
// app, which has the last word: this only spares the user a round trip.

const HOST = "github.com/";
// Each is a channel of its own, with its own meaning, picked from the list.
const BUILTIN = ["xiufengsun/TokenTracker", "LceAn/DuneTally", "LceAn/TokenTracker"];
// A GitHub account or organization: letters and digits, hyphens in between.
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
// A GitHub repository: letters, digits, dots, underscores and hyphens.
const REPO = /^[A-Za-z0-9_.-]{1,100}$/;

/**
 * Accepts `owner/repo`, `github.com/owner/repo`, or the repository's http(s)
 * address, each with or without a trailing slash or `.git`, and answers
 * { repo } in the case it was typed in. Anything else answers
 * { error: "shape" | "not_github" | "builtin" }.
 */
export function normalizeCustomRepo(input) {
  let text = String(input ?? "").trim();
  if (!text || text.length > 500) return { error: "shape" };

  const scheme = text.indexOf("://");
  let addressed = false;
  if (scheme >= 0) {
    const prefix = text.slice(0, scheme + 3).toLowerCase();
    // GitHub over the web only: any other scheme is not a repository address.
    if (prefix !== "https://" && prefix !== "http://") return { error: "not_github" };
    text = text.slice(scheme + 3);
    addressed = true;
  }
  const onGitHub = text.slice(0, HOST.length).toLowerCase() === HOST;
  // An address on some other site is not a repository here.
  if (addressed && !onGitHub) return { error: "not_github" };
  if (onGitHub) text = text.slice(HOST.length);
  text = text.replace(/\/+$/, "");

  // Exactly owner and repository, in that order, with nothing after.
  const parts = text.split("/");
  if (parts.length !== 2) return { error: "shape" };
  const [owner, rawRepo] = parts;
  const repo = rawRepo.toLowerCase().endsWith(".git") ? rawRepo.slice(0, -4) : rawRepo;
  if (!OWNER.test(owner) || !REPO.test(repo) || !/[A-Za-z0-9]/.test(repo)) return { error: "shape" };

  const normalized = `${owner}/${repo}`;
  if (BUILTIN.some((builtin) => builtin.toLowerCase() === normalized.toLowerCase())) return { error: "builtin" };
  return { repo: normalized };
}
