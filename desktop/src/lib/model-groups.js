// Models the user merges into one row.
//
// The same model is often spelled differently by different tools — a vendor
// prefix (`anthropic/claude-sonnet-4`), a dated suffix, a `-fast` variant —
// and the dashboard lists each spelling as a model of its own. A small JSON
// file beside config.json holds groups, each saying which spellings are one
// model: the canonical name that is shown, and the other names that fold
// into it.
//
//   {
//     "version": 1,
//     "groups": [
//       { "name": "claude-sonnet-4", "members": ["anthropic/claude-sonnet-4", "claude-sonnet-4-20250514"] }
//     ]
//   }
//
// Names match without case, exactly as usage shows them (only the ends are
// trimmed). A spelling belongs to one group at most. The file is the user's,
// written by the settings page. Anything wrong with it — unreadable, not
// JSON, one group that does not hold up — means the whole file is ignored,
// never an error. Pure functions only; the local API keeps the path.

const fs = require("node:fs");

const FILE_NAME = "model-groups.json";
const VERSION = 1;
const MAX_GROUPS = 200;
const MAX_MEMBERS = 50;
const MAX_FILE_BYTES = 256 * 1024;
const MAX_ID_LENGTH = 200;

const fail = (code, extra = {}) => ({ ok: false, code, ...extra });

// A model id exactly as usage shows it: only the ends are trimmed. A control
// character has no business in one.
function normalizeId(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_ID_LENGTH || /[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  return trimmed;
}

// One group, checked. → { ok: true, group } | { ok: false, code, field, member? }
function normalizeGroup(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return fail("not_an_object");
  const name = normalizeId(input.name);
  if (!name) return fail("name", { field: "name" });
  const members = input.members === undefined ? [] : input.members;
  if (!Array.isArray(members)) return fail("members", { field: "members" });
  if (members.length > MAX_MEMBERS) return fail("too_many_members", { field: "members" });
  const seen = new Set([name.toLowerCase()]);
  const kept = [];
  for (const item of members) {
    const member = normalizeId(item);
    if (!member) return fail("member", { field: "members" });
    const key = member.toLowerCase();
    // A spelling listed twice, or the canonical name again, is written once.
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(member);
  }
  // A group of one is no group: it would only rename the row.
  if (!kept.length) return fail("member", { field: "members" });
  return { ok: true, group: { name, members: kept } };
}

// The whole list, checked: what the settings page sends and what the file
// holds. → { ok: true, groups } | { ok: false, code, index, field }
function normalizeGroups(input) {
  if (!Array.isArray(input)) return fail("not_a_list");
  if (input.length > MAX_GROUPS) return fail("too_many_groups");
  const groups = [];
  const owner = new Map(); // lower-cased spelling -> index of the group it is in
  for (const [index, item] of input.entries()) {
    const result = normalizeGroup(item);
    if (!result.ok) return { ...result, index };
    const { name, members } = result.group;
    for (const spelling of [name, ...members]) {
      const key = spelling.toLowerCase();
      if (owner.has(key)) {
        // A spelling in two groups would leave which name it is shown under a guess.
        return fail("duplicate_model", { index, field: owner.get(key) === index ? "members" : "name", model: spelling });
      }
      owner.set(key, index);
    }
    groups.push(result.group);
  }
  return { ok: true, groups };
}

// The file's text. Other fields than `groups` are left alone, for a later
// version to add; a file that says it is another version is not guessed at.
function parseModelGroupsFile(text) {
  let parsed;
  try {
    parsed = JSON.parse(String(text).replace(/^\uFEFF/, ""));
  } catch {
    return fail("invalid_json");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fail("invalid_shape");
  if (parsed.version !== undefined && parsed.version !== VERSION) return fail("unsupported_version");
  return normalizeGroups(parsed.groups);
}

// What is on disk at filePath, as { stamp, groups, error, index }. Never throws:
// a file that cannot be read, or does not hold up, comes back as ignored.
function readModelGroupsFile(filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch (error) {
    const absent = error.code === "ENOENT" || error.code === "ENOTDIR";
    return { stamp: absent ? "absent" : `unreadable:${error.code || "error"}`, groups: [],
      error: absent ? null : "read_error", index: null };
  }
  if (!stat.isFile()) return { stamp: `not-a-file:${stat.ino}:${stat.mtimeMs}`, groups: [], error: "invalid_shape", index: null };
  if (stat.size > MAX_FILE_BYTES) {
    return { stamp: `too-large:${stat.ino}:${stat.size}:${stat.mtimeMs}`, groups: [], error: "too_large", index: null };
  }
  let text;
  try {
    text = fs.readFileSync(filePath, "utf8");
  } catch {
    return { stamp: `unreadable:${stat.ino}:${stat.mtimeMs}`, groups: [], error: "read_error", index: null };
  }
  const parsed = parseModelGroupsFile(text);
  if (!parsed.ok) return { stamp: text, groups: [], error: parsed.code, index: parsed.index ?? null };
  return { stamp: text, groups: parsed.groups, error: null, index: null };
}

// The file as it stands, for a save that replaces only its groups.
function readModelGroupsDocument(filePath) {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, ""));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

// The text of a file holding `groups`: they replace the old ones, and every
// other field of `document` survives.
function serializeModelGroupsFile(document, groups) {
  const kept = document && typeof document === "object" && !Array.isArray(document) ? document : {};
  return `${JSON.stringify({ ...kept, version: VERSION, groups }, null, 2)}\n`;
}

module.exports = {
  FILE_NAME,
  MAX_GROUPS,
  MAX_MEMBERS,
  normalizeGroups,
  parseModelGroupsFile,
  readModelGroupsFile,
  readModelGroupsDocument,
  serializeModelGroupsFile,
};
