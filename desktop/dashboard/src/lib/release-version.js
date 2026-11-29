// Compares release tags with the running version. Accepts "v2.0.0" and the
// fork's first release, which was tagged after upstream ("v1.5.29-fork.1")
// before the fork started its own numbering. Anything else is not a version: a
// tag that cannot be parsed must never turn into an update prompt.
const TAG = /^v?(\d+)\.(\d+)\.(\d+)(?:-fork\.(\d+))?$/;

export function parseReleaseVersion(value) {
  const match = TAG.exec(String(value || "").trim());
  if (!match) return null;
  return {
    base: match.slice(1, 4).map(Number),
    fork: match[4] === undefined ? -1 : Number(match[4]),
  };
}

// Less than zero when `a` is older than `b`, zero when the same, more than
// zero when newer. An unparsable side compares as "not older".
export function compareReleaseVersions(a, b) {
  const left = parseReleaseVersion(a);
  const right = parseReleaseVersion(b);
  if (!left || !right) return 0;
  for (let i = 0; i < left.base.length; i += 1) {
    if (left.base[i] !== right.base[i]) return left.base[i] < right.base[i] ? -1 : 1;
  }
  return Math.sign(left.fork - right.fork);
}

export function hasUpdate(current, latest) {
  return compareReleaseVersions(current, latest) < 0;
}
