// How the three ways to run Token Tracker compare, as the table the feature
// page shows. One row per capability, one column per plan, and a cell that
// says yes, partly, or not at all — the same shape a plan comparison takes on
// a vendor's pricing page, so "does this one have it" is answered by looking,
// not by reading a paragraph.
//
// The three columns are the three things a person can actually choose:
//   local      the desktop apps on their own, free, no account
//   community  this fork's hosted instance or one run by the reader, free
//   official   the original author's cloud, which may charge
//
// Values: "yes", "partial", "no". Anything the local apps cannot do without a
// cloud is "no" there, and a cloud-only addition is "no" in the other two.
//
// A row carries a one-line note under its title, which says what the
// capability is; a cell may carry a note of its own where the mark alone would
// mislead — "yes" to a leaderboard, but which leaderboard. A note is a copy
// key, so it reads in the reader's language and goes through the registry.
//
// The table ships inside the app, so it is only ever as new as the build: a
// capability the fork adds gets its row here in the same version, and the
// footnote names the version of the original project it was read against
// instead of leaving that unsaid.
//
// Read against the original project's v1.5.59 (2026-12-18; v1.5.58 and
// v1.5.59 brought a star button that stars from the dashboard, a Sessions
// page served from its cache and FreePi, none of which moves a row): its
// apps have the
// server picker and the connection test since v1.5.56, so those two are no
// longer this fork's alone; its self-host scripts say "technical preview" and
// do not yet walk an empty machine to a working instance, which is a part;
// it has no step-by-step guide for switching servers, no device merge, no
// history import, no update interval, track or source, no sidebar management,
// no pages under About for the pull requests it was offered or for a roadmap,
// and no way to bring an official account's history to another server. The
// hosted instance serves the leaderboard, the public profile pages and the
// visibility toggle, and from 2.2.6 the twelve badges a server works out and
// the README badge with the profile card.

export const PLAN_COLUMNS = [
  { id: "local", label: "settings.plans.column.local", hint: "settings.plans.column.localHint" },
  { id: "community", label: "settings.plans.column.community", hint: "settings.plans.column.communityHint" },
  { id: "official", label: "settings.plans.column.official", hint: "settings.plans.column.officialHint" },
];

const ALL = { local: "yes", community: "yes", official: "yes" };

const row = (id, values, cells) => ({
  id,
  title: `settings.plans.item.${id}`,
  note: `settings.plans.item.${id}.note`,
  values,
  cells: cells || {},
});

export const PLAN_GROUPS = [
  {
    id: "local",
    title: "settings.plans.group.local",
    description: "settings.plans.group.localHint",
    items: [
      row("tools", ALL),
      row("pricing", ALL),
      row("projects", ALL),
      row("limits", ALL),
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
      row("switch", ALL),
      row("test", ALL),
      // Each instance has a board of its own, and this fork's instances one per tool.
      row("leaderboard", { local: "no", community: "yes", official: "yes" }, {
        community: "settings.plans.cell.leaderboard.community",
        official: "settings.plans.cell.leaderboard.official",
      }),
      // Profile pages and the README badge work on this fork's instances, the
      // badge from 2.2.6, each instance its own.
      row("profile", { local: "no", community: "yes", official: "yes" }, {
        community: "settings.plans.cell.profile.community",
      }),
      // A share card is made on this machine; a public link needs a profile page.
      row("share", { local: "partial", community: "yes", official: "yes" }, {
        local: "settings.plans.cell.share.local",
      }),
      // Four badges are worked out on the device itself and follow the account
      // (2.2.1, and the fourth in 2.2.5); from 2.2.6 the other twelve are
      // worked out by the instance too, from the usage it holds.
      row("achievements", { local: "partial", community: "yes", official: "yes" }, {
        local: "settings.plans.cell.achievements.local",
        community: "settings.plans.cell.achievements.community",
        official: "settings.plans.cell.achievements.official",
      }),
      // A picture of the reader's own, cropped square, kept with the account.
      row("avatar", { local: "no", community: "yes", official: "no" }),
    ],
  },
  {
    id: "fork",
    title: "settings.plans.group.fork",
    description: "settings.plans.group.forkHint",
    items: [
      row("hosted", { local: "no", community: "yes", official: "no" }, {
        community: "settings.plans.cell.hosted.community",
      }),
      row("deploy", { local: "no", community: "yes", official: "partial" }, {
        official: "settings.plans.cell.deploy.official",
      }),
      row("wizard", { local: "no", community: "yes", official: "no" }),
      row("devices", { local: "no", community: "yes", official: "no" }),
      row("history", { local: "no", community: "yes", official: "no" }),
      // Read from what the build carries, so there with no server and no account.
      row("updates", { local: "yes", community: "yes", official: "no" }),
      row("channel", { local: "yes", community: "yes", official: "no" }),
      row("prices", { local: "yes", community: "yes", official: "no" }),
      row("sidebar", { local: "yes", community: "yes", official: "no" }),
      row("about", { local: "yes", community: "yes", official: "no" }),
    ],
  },
];

export const PLAN_VALUES = ["yes", "partial", "no"];

// The fork's additions that are worth naming first, on the feature page above
// the table: in the order a person new to the fork meets them, each with the
// version of this fork that brought it. The words are copy keys
// (features.highlight.<id>.title and .body); the icon is drawn by the page.
export const HIGHLIGHTS = [
  { id: "pick", icon: "pick", since: "2.0.0" },
  { id: "hosted", icon: "hosted", since: "2.1.0" },
  { id: "own", icon: "own", since: "2.0.0" },
  { id: "history", icon: "history", since: "2.2.4" },
  { id: "badges", icon: "badges", since: "2.2.1" },
  { id: "merge", icon: "merge", since: "2.2.2" },
  { id: "updates", icon: "updates", since: "2.0.0" },
  { id: "prices", icon: "prices", since: "2.2.0" },
  { id: "layout", icon: "layout", since: "2.2.0" },
];

// The three ways to run it as a choice, each with the step to take. The
// self-hosting guide is a page of this app; the other two leave it.
export const CHOICES = [
  { id: "local", action: { label: "features.action.download", href: "release" } },
  { id: "hosted", action: { label: "features.action.hosted", href: "site" } },
  { id: "self", action: { label: "features.action.selfHost", to: "/self-host" } },
];
