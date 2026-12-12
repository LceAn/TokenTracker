// Which pages the sidebar lists, in what order and under which heading, and
// which are left out. The choice is a person's, made once under Settings →
// Appearance → Sidebar; this file holds the rules for keeping it sound while
// the pages themselves come and go between versions.
//
// A choice is `{ groups: [{ id, items: [pageId…] }…], hidden: [pageId…] }`, and
// the pages a build has come from `getNavGroups()` in the sidebar.

// The one page that can never be hidden: without it there is no way back to
// the settings that hide the rest.
export const ALWAYS_SHOWN = "settings";

const isList = (value) => Array.isArray(value);

/**
 * A stored choice laid over the pages a build has:
 *  - groups and pages that still exist keep their stored order;
 *  - a group or page that is new goes where it is by default, after what was
 *    stored, so an addition is seen and not filed away;
 *  - one that no longer exists is dropped;
 *  - the settings page is never hidden.
 */
export function mergeSidebarNavPrefs(stored, defaultGroups) {
  const home = new Map();
  for (const group of defaultGroups) {
    for (const item of group.items) home.set(item.id, group.id);
  }

  const storedGroups = isList(stored?.groups) ? stored.groups : [];
  const groupIds = [];
  for (const entry of storedGroups) {
    const exists = entry && defaultGroups.some((group) => group.id === entry.id);
    if (exists && !groupIds.includes(entry.id)) groupIds.push(entry.id);
  }
  for (const group of defaultGroups) {
    if (!groupIds.includes(group.id)) groupIds.push(group.id);
  }

  const placed = new Set();
  const groups = groupIds.map((id) => {
    const entry = storedGroups.find((candidate) => candidate && candidate.id === id);
    const items = [];
    if (isList(entry?.items)) {
      for (const itemId of entry.items) {
        if (home.has(itemId) && !placed.has(itemId)) {
          placed.add(itemId);
          items.push(itemId);
        }
      }
    }
    return { id, items };
  });
  // `home` keeps the default order, so a new page lands after the ones it follows by default.
  for (const [itemId, groupId] of home) {
    if (!placed.has(itemId)) groups.find((group) => group.id === groupId).items.push(itemId);
  }

  const hidden = isList(stored?.hidden)
    ? stored.hidden.filter((itemId) => home.has(itemId) && itemId !== ALWAYS_SHOWN)
    : [];
  return { groups, hidden: [...new Set(hidden)] };
}

/**
 * The pages a build has, arranged as the choice says: groups in their chosen
 * order, each with its pages in theirs. A group left empty is left out. The
 * pages a build cannot open are for the caller to filter, since that depends
 * on where the dashboard is running.
 *
 * @param {Array<{id, label, items: Array<{id}>}>} defaultGroups - from getNavGroups().
 * @param {{groups: Array<{id, items: string[]}>, hidden: string[]}} prefs - a merged choice.
 * @param {{includeHidden?: boolean, omit?: Set<string>}} [options] - `includeHidden` keeps the
 *   hidden pages in place, for the list that edits the choice; `omit` leaves
 *   out the pages that stand elsewhere (see sidebar-account-menu.js), wherever
 *   the choice files them.
 */
export function listSidebarNavGroups(defaultGroups, prefs, { includeHidden = false, omit } = {}) {
  const pages = new Map(defaultGroups.flatMap((group) => group.items.map((item) => [item.id, item])));
  const labels = new Map(defaultGroups.map((group) => [group.id, group.label]));
  const hidden = new Set(prefs.hidden);
  const groups = [];
  for (const stored of prefs.groups) {
    if (!labels.has(stored.id)) continue;
    const items = stored.items
      .map((itemId) => pages.get(itemId))
      .filter(Boolean)
      .filter((item) => !omit?.has(item.id))
      .filter((item) => includeHidden || !hidden.has(item.id));
    if (items.length) groups.push({ id: stored.id, label: labels.get(stored.id), items });
  }
  return groups;
}

/**
 * Puts `activeId` where `overId` is, closing the gap it leaves behind. Either
 * page may be in any group. It lands as a dragged page is seen to land, next
 * to the page it is dropped on: coming from above, under that page; from
 * below, over it. That is what the list shows while the page is dragged, and
 * the same rule as within one group.
 */
export function moveSidebarNavItem(prefs, activeId, overId) {
  // Both must be pages of this choice: one that is not is left out, not put in.
  const listed = (id) => prefs.groups.some((group) => group.items.includes(id));
  if (!listed(activeId) || !listed(overId) || activeId === overId) return prefs;
  // Which way round the two are, from the top of the whole list to its bottom.
  const flat = prefs.groups.flatMap((group) => group.items);
  const downward = flat.indexOf(activeId) < flat.indexOf(overId);
  const groups = prefs.groups.map((group) => ({ ...group, items: group.items.filter((id) => id !== activeId) }));
  const items = groups.find((group) => group.items.includes(overId)).items;
  items.splice(items.indexOf(overId) + (downward ? 1 : 0), 0, activeId);
  return { ...prefs, groups };
}

// Where a page can be dropped besides on another page: the heading of a group,
// which puts the page first in that group, and the space of a group left empty,
// which puts it there. Such targets are told from pages by their ids.
export const GROUP_HEAD = "group-head:";
export const GROUP_SPACE = "group-space:";
export const groupHeadTarget = (groupId) => GROUP_HEAD + groupId;
export const groupSpaceTarget = (groupId) => GROUP_SPACE + groupId;
export const isGroupTarget = (id) => typeof id === "string" && (id.startsWith(GROUP_HEAD) || id.startsWith(GROUP_SPACE));

/** What a drop target that is not a page means: the group and whether the page goes to its start or its end. Nothing for a page, or for anything else. */
export function readGroupTarget(id) {
  if (typeof id !== "string") return null;
  if (id.startsWith(GROUP_HEAD)) return { groupId: id.slice(GROUP_HEAD.length), edge: "start" };
  if (id.startsWith(GROUP_SPACE)) return { groupId: id.slice(GROUP_SPACE.length), edge: "end" };
  return null;
}

/**
 * Where a dragged page lands when it is dropped on `overId`: another page, a
 * group's heading or an empty group's space. Nothing, or a target that is
 * neither, leaves the choice as it is.
 */
export function dropSidebarNavItem(prefs, activeId, overId) {
  const target = readGroupTarget(overId);
  if (target) return insertSidebarNavItem(prefs, activeId, target.groupId, target.edge);
  return moveSidebarNavItem(prefs, activeId, overId);
}

/** Puts `activeId` first (`edge` "start") or last ("end") in a group, wherever the page was. */
export function insertSidebarNavItem(prefs, activeId, groupId, edge) {
  if (!prefs.groups.some((group) => group.items.includes(activeId))) return prefs;
  const groups = prefs.groups.map((group) => ({ ...group, items: group.items.filter((id) => id !== activeId) }));
  const target = groups.find((group) => group.id === groupId);
  if (!target) return prefs;
  if (edge === "start") target.items.unshift(activeId);
  else target.items.push(activeId);
  return { ...prefs, groups };
}

/**
 * Moves a page one step up (`step` -1) or down (+1) in the list as read top to
 * bottom, across group headings. Each group keeps its number of pages, so a
 * step across a heading swaps the two pages between the groups. The pages in
 * `omit` stand elsewhere (see sidebar-account-menu.js): they are stepped over,
 * and stay where they are.
 */
export function shiftSidebarNavItem(prefs, itemId, step, omit) {
  if (omit?.has(itemId)) return prefs;
  const flat = prefs.groups.flatMap((group) => group.items).filter((id) => !omit?.has(id));
  const from = flat.indexOf(itemId);
  const to = from + step;
  if (from === -1 || to < 0 || to >= flat.length) return prefs;
  const neighbour = flat[to];
  flat[to] = itemId;
  flat[from] = neighbour;
  let at = 0;
  const groups = prefs.groups.map((group) => ({
    ...group,
    items: group.items.map((id) => (omit?.has(id) ? id : flat[at++])),
  }));
  return { ...prefs, groups };
}

/** Hides or shows a page in the sidebar. The settings page stays shown whatever is asked. */
export function setSidebarNavItemHidden(prefs, itemId, hidden) {
  if (!itemId || itemId === ALWAYS_SHOWN) return prefs;
  const next = prefs.hidden.filter((id) => id !== itemId);
  if (hidden) next.push(itemId);
  if (next.length === prefs.hidden.length) return prefs;
  return { ...prefs, hidden: next };
}

export function sameSidebarNavPrefs(left, right) {
  if (left === right) return true;
  if (left.groups.length !== right.groups.length || left.hidden.length !== right.hidden.length) return false;
  return left.groups.every((group, index) => {
    const other = right.groups[index];
    return other.id === group.id && other.items.length === group.items.length && other.items.every((id, at) => id === group.items[at]);
  }) && left.hidden.every((id) => right.hidden.includes(id));
}
