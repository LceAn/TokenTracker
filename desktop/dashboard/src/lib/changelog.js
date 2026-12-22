import changelogMarkdown from "../../../../CHANGELOG.md?raw";
import { splitReleaseNotes } from "./release-notes";
import { compareReleaseVersions, hasUpdate } from "./release-version";

// The fork's release notes ship with the dashboard. CHANGELOG.md at the
// repository root holds one section per release, newest first, and each
// section is bilingual: the Chinese half, a line holding only `---`, the
// English half. A section's changes sit under 这一版有什么 / Changes in this
// release in three groups, which is what the What's new page summarizes.
//
// Here a section becomes the same shape GitHub sends for a release, so the
// page reads the changelog that came with the build and GitHub's live list
// through one code path: offline, the history is all there.

export const UNRELEASED = "未发布";

const ENTRY = /^## \[([^\]]+)\](?:\s+—\s+(\d{4}-\d{2}-\d{2}))?(?:\s+·\s+上游 (v\d+\.\d+\.\d+))?\s*$/;
const RELEASE_PAGE = /^发布页 \/ Release page: (https:\/\/\S+)\s*$/;
const VERSION = /^\d+\.\d+\.\d+(-fork\.\d+)?$/;

// A line that opens or closes a fenced block of code, whatever is in it.
function fenceStates(lines) {
  const states = [];
  let inside = false;
  for (const line of lines) {
    if (/^(```|~~~)/.test(line)) {
      states.push(true);
      inside = !inside;
      continue;
    }
    states.push(inside);
  }
  return states;
}

/**
 * The released sections of a changelog, newest first: `{ version, date,
 * upstream, releaseUrl, body }`, the body being the two halves around their
 * divider. The unreleased section is left out: it describes no release yet,
 * and whatever it holds cannot be newer than the build that carries it.
 */
export function parseChangelog(text) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  const fenced = fenceStates(lines);
  const entries = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (fenced[index]) continue;
    const match = ENTRY.exec(lines[index]);
    if (!match) continue;
    if (entries.length) entries.at(-1).end = index;
    entries.push({ version: match[1], date: match[2] || "", upstream: match[3] || "", start: index, end: lines.length });
  }
  return entries.flatMap((entry) => {
    if (entry.version === UNRELEASED || !VERSION.test(entry.version)) return [];
    const start = entry.start + 1;
    const body = lines.slice(start, entry.end);
    const page = body.find((line) => RELEASE_PAGE.test(line));
    const divider = body.findIndex((line, index) => !fenced[start + index] && /^---\s*$/.test(line));
    if (divider < 0) return [];
    const zh = body.slice(0, divider).filter((line) => !RELEASE_PAGE.test(line)).join("\n").trim();
    const en = body.slice(divider + 1).join("\n").trim();
    if (!zh || !en) return [];
    return [{
      version: entry.version,
      date: entry.date,
      upstream: entry.upstream,
      releaseUrl: page ? RELEASE_PAGE.exec(page)[1] : "",
      body: `${zh}\n\n---\n\n${en}`,
    }];
  });
}

// The release object the updates code reads, the way GitHub's list gives
// one; tags carry the v the repository's tags have.
export function changelogRelease(entry) {
  return {
    tag: `v${entry.version}`,
    name: "",
    publishedAt: entry.date ? `${entry.date}T00:00:00Z` : "",
    htmlUrl: entry.releaseUrl,
    body: entry.body,
    prerelease: false,
    draft: false,
    source: "changelog",
    // Which version of the original project the release carries; GitHub's
    // list does not say, and the About page of the site does.
    upstream: entry.upstream || "",
  };
}

let cached = null;
export function changelogReleases() {
  if (!cached) cached = parseChangelog(changelogMarkdown).map(changelogRelease);
  return cached;
}

// One list out of the changelog that came with the build and GitHub's live
// one, newest first. The changelog's notes win where both have a version,
// since they are the source the release page is generated from; a version
// only GitHub knows is still listed, and GitHub's publish time is kept.
export function mergeReleases(changelog, live) {
  const byVersion = new Map();
  const versionOf = (tag) => String(tag || "").replace(/^v/, "");
  const put = (release) => {
    const version = versionOf(release.tag);
    if (!version) return;
    byVersion.set(version, { ...(byVersion.get(version) || {}), ...release });
  };
  for (const release of changelog || []) put(release);
  for (const release of live || []) {
    const version = versionOf(release.tag);
    const known = byVersion.get(version);
    put(known ? { ...release, body: known.body || release.body, htmlUrl: known.htmlUrl || release.htmlUrl, source: known.source } : release);
  }
  return [...byVersion.values()].sort((a, b) => compareReleaseVersions(versionOf(b.tag), versionOf(a.tag)));
}

// Every published release newer than `currentVersion`, newest first: what
// the page shows when there is an update, so a reader sees each version
// they would cross, not only the newest.
export function releasesSince(releases, currentVersion) {
  if (!currentVersion) return [];
  return (releases || []).filter((release) => !release.draft && !release.prerelease && hasUpdate(currentVersion, release.tag));
}

// The notes of one release in the reader's language, or "" when there are none.
export function notesOf(release, locale) {
  return release?.body ? splitReleaseNotes(release.body, locale) || "" : "";
}
