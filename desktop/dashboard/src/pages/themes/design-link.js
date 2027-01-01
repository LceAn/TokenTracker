import { parsePack } from "../../lib/theme/pack";

// A private-by-default exchange between browsers. Nothing is listed on the
// server. Anyone who receives this link can inspect the entire public-safe pack.
const prefix = "#design=";
const maxLength = 7800;
export function designUrl(pack, origin = window.location.origin) {
  const safe = parsePack(pack,true);
  if (!safe) return null;
  const url = new URL("/themes",origin);
  if (!["http:","https:"].includes(url.protocol)) return null;
  url.hash = prefix + encodeURIComponent(JSON.stringify(safe));
  return url.href.length <= maxLength ? url.href : null;
}

// Undefined means no handoff. Null means a malformed/oversized handoff,
// which should produce an error without touching the current draft.
export function readDesignHash(hash) {
  if (!hash?.startsWith(prefix)) return undefined;
  if (hash.length > maxLength) return null;
  try {
    const raw = JSON.parse(decodeURIComponent(hash.slice(prefix.length)));
    return parsePack(raw,true);
  } catch { return null; }
}

export function creditRemix(pack) {
  const source = [pack.name,pack.author].filter(Boolean).join(" · ");
  return { ...pack, author:"", credit:source.slice(0,100).replace(/[\uD800-\uDBFF]$/, "").trimEnd() };
}

export function selectPart(pack, part) {
  if (!part) return pack;
  if (!pack?.[part]) return null;
  const { schema,name,author,description,credit } = pack;
  const data = { ...pack[part] };
  // A detached instrument keeps its accent, independent of the viewer's theme.
  const hue = pack.dashboard?.theme?.colors.light.accent;
  if (hue && (part === "widget" || part === "menubar") && data.accent === "auto") data.accent = hue;
  return parsePack({schema,name,author,description,credit,[part]:data});
}
