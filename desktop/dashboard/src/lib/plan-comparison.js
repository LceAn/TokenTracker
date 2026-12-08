// How the three ways to run Token Tracker compare, as the table the feature
// page shows. One row per capability, one column per plan, and a cell that
// says yes, partly, or not at all — the same shape a plan comparison takes on
// a vendor's pricing page, so "does this one have it" is answered by looking,
// not by reading a paragraph.
//
// The three columns are the three things a person can actually choose:
//   local      the desktop apps on their own, free, no account
//   community  this fork's hosted instance, free
//   official   the original author's cloud, which may charge
//
// Values: "yes", "partial", "no". Anything the local apps cannot do without a
// cloud is "no" there, and a cloud-only addition is "no" in the other two.
//
// Checked against the two clouds (updated 2026-12-09 after upgrading the hosted
// instance to the 18-function 2.2.0 bundle): the hosted instance serves the
// leaderboard, public profile pages and visibility toggle, while README SVG
// badges and achievements remain official-cloud only. What the fork's own apps
// do (the last group) is there for whoever uses those apps, so it holds for the
// community column too.

export const PLAN_COLUMNS = [
  { id: "local", label: "settings.plans.column.local", hint: "settings.plans.column.localHint" },
  { id: "community", label: "settings.plans.column.community", hint: "settings.plans.column.communityHint" },
  { id: "official", label: "settings.plans.column.official", hint: "settings.plans.column.officialHint" },
];

const row = (id, values) => ({ id, title: `settings.plans.item.${id}`, values });

export const PLAN_GROUPS = [
  {
    id: "local",
    title: "settings.plans.group.local",
    description: "settings.plans.group.localHint",
    items: [
      row("tools", { local: "yes", community: "yes", official: "yes" }),
      row("pricing", { local: "yes", community: "yes", official: "yes" }),
      row("projects", { local: "yes", community: "yes", official: "yes" }),
      row("limits", { local: "yes", community: "yes", official: "yes" }),
      row("desktop", { local: "yes", community: "no", official: "no" }),
      row("offline", { local: "yes", community: "no", official: "no" }),
    ],
  },
  {
    id: "cloud",
    title: "settings.plans.group.cloud",
    description: "settings.plans.group.cloudHint",
    items: [
      row("account", { local: "no", community: "yes", official: "yes" }),
      row("sync", { local: "no", community: "yes", official: "yes" }),
      row("web", { local: "no", community: "yes", official: "yes" }),
      // A share card is made on this machine; a public link needs a profile page.
      row("share", { local: "partial", community: "partial", official: "yes" }),
      row("leaderboard", { local: "no", community: "yes", official: "yes" }),
      // Profile pages work on the hosted instance; README SVG badges are still official-only.
      row("profile", { local: "no", community: "partial", official: "yes" }),
      row("achievements", { local: "no", community: "no", official: "yes" }),
    ],
  },
  {
    id: "fork",
    title: "settings.plans.group.fork",
    description: "settings.plans.group.forkHint",
    items: [
      row("switch", { local: "yes", community: "yes", official: "no" }),
      row("test", { local: "yes", community: "yes", official: "no" }),
      row("channel", { local: "yes", community: "yes", official: "no" }),
      row("deploy", { local: "no", community: "yes", official: "no" }),
    ],
  },
];

export const PLAN_VALUES = ["yes", "partial", "no"];
