// What this fork adds to the original project, in the order it was built. One
// entry per line of the feature guide: the copy keys of its title and
// description, the platforms it is on, and — where it was proposed to the
// original project — the pull request there, with the state it had when this
// list was written. GitHub gives the live state when it can be reached; the
// recorded one is what shows otherwise.

// The original project's repository, where this fork's pull requests are.
export const UPSTREAM_PULLS_REPO = "xiufengsun/TokenTracker";

export const FORK_PLATFORMS = ["windows", "macos", "linux", "web"];

// Every platform the dashboard itself reaches.
const EVERYWHERE = [...FORK_PLATFORMS];

function entry(kind, id, platforms, upstream = null, upstreamState = null) {
  return {
    id,
    kind,
    title: `settings.features.fork.${id}.title`,
    description: `settings.features.fork.${id}.description`,
    platforms,
    upstream,
    upstreamState,
  };
}

const feature = (id, platforms, upstream, upstreamState) => entry("feature", id, platforms, upstream, upstreamState);
const fix = (id, upstream, upstreamState) => entry("fix", id, EVERYWHERE, upstream, upstreamState);

export const FORK_FEATURES = [
  feature("selfHost", EVERYWHERE, 1082, "open"),
  feature("connectTest", EVERYWHERE, 1084, "open"),
  feature("switchConfirm", EVERYWHERE, 1085, "open"),
  feature("serverPicker", EVERYWHERE, 1086, "open"),
  feature("cloudTitle", EVERYWHERE, 1079, "closed"),
  feature("about", EVERYWHERE, 1081, "open"),
  feature("updateChannel", ["windows"]),
  feature("releases", ["windows", "macos", "linux"]),
  feature("hosted", EVERYWHERE),
  feature("account", EVERYWHERE),
  feature("whatsNew", EVERYWHERE),
  feature("community", EVERYWHERE),
  fix("fixT3", 1195, "merged"),
  fix("fixCursor", 1196, "open"),
  fix("fixPi", 1197, "open"),
];

// The pull requests to ask GitHub about, smallest number first.
export const UPSTREAM_PULL_NUMBERS = FORK_FEATURES
  .map((item) => item.upstream)
  .filter((number) => Number.isInteger(number))
  .sort((a, b) => a - b);
