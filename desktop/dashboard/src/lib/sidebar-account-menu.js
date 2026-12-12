// The pages that stand in the menu of the account, at the bottom of the
// sidebar in the community edition's layout, instead of in the list of pages
// above it: the profile, the achievements and the settings. Which pages those
// are is said here once; the sidebar, its menu and the list under Settings that
// edits the sidebar's pages all read it.

export const ACCOUNT_MENU_PAGES = ["account", "achievements", "settings"];

export const ACCOUNT_MENU_PAGE_IDS = new Set(ACCOUNT_MENU_PAGES);

/**
 * Those pages in the order the menu lists them, taken from the sidebar's own
 * pages, so that where each one goes and how it is drawn stay said in one
 * place. A page this build does not have is not in the menu.
 *
 * @param {Array<{id, label, items: Array<{id}>}>} defaultGroups - from getNavGroups().
 */
export function accountMenuPages(defaultGroups) {
  const pages = new Map((Array.isArray(defaultGroups) ? defaultGroups : []).flatMap((group) => group.items.map((item) => [item.id, item])));
  return ACCOUNT_MENU_PAGES.flatMap((id) => (pages.has(id) ? [pages.get(id)] : []));
}

/**
 * The sidebar's groups without those pages: what the community edition's
 * layout lists above its account. A group left with no page is left out, as
 * one a reader emptied is.
 */
export function withoutAccountMenuPages(groups) {
  return (Array.isArray(groups) ? groups : [])
    .map((group) => ({ ...group, items: group.items.filter((item) => !ACCOUNT_MENU_PAGE_IDS.has(item.id)) }))
    .filter((group) => group.items.length > 0);
}
