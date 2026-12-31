import React, { useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { useTheme } from "../../hooks/useTheme.js";
import { COMMUNITY_V1_LAYOUT, isCommunityLayout, useSidebarLayout } from "../../hooks/use-sidebar-layout.js";
import { useUpdates } from "../../contexts/UpdatesContext.jsx";
import { withoutAccountMenuPages } from "../../lib/sidebar-account-menu.js";
import { RELEASE_REPO } from "../../lib/release-repo";
import { SidebarBrand } from "./SidebarBrand.jsx";
import { SidebarAccountMenu } from "./SidebarAccountMenu.jsx";
import { NavigationTabs } from "./GlassControls.jsx";
import { isNativeLinuxApp, isNativeWindowsApp } from "../../lib/native-bridge.js";
import {
  isActive,
  NavGroupLabel,
  NavItem,
  SidebarBody,
  StarPill,
  ThemePill,
  UpdatesPill,
  UpdateVersionPill,
  useNavGroups,
  useRadarSignalCount,
  utilityPillClass,
} from "./Sidebar.jsx";

// How the community edition arranges the sidebar, in a file of its own so
// that Sidebar.jsx keeps the layout upstream draws, untouched, right beside
// it. The two share the pages list and the pills, and the account control —
// which opens the menu here, and goes to the settings page there — and
// differ only in where each stands:
//
//   community V2 (the default): the brand at the top left with the project's
//     star beside it, and an update to install, while there is one, as a round
//     button under them; the pages, then the account, the collapse control
//     and the theme switch on one row at the bottom. The account's own pages
//     — the profile, the achievements, the settings — are in the menu its
//     control opens (SidebarAccountMenu.jsx), not in the list.
//   community V1: the same parts in the other order, turned upside down. The
//     account and the collapse control share the first row, the pages follow
//     under them, and the brand closes the sidebar at the bottom, with the
//     star, an update naming its version and the theme switch beside it. A
//     reader who likes the brand in reach of the pointer, and the account
//     where the original project puts it, chooses this one.
//   upstream's (Original): account at the top, pages, then theme, update and
//     star below; no brand, and every page, the account's included, in the
//     list.
//
// In V2 the update button has a row of its own, and only while there is an
// update to install: the brand's row is full with the brand and the star, and
// the bottom row holds the account, which a fourth control there leaves too
// little of the sidebar for its name. In V1 it joins the bottom row as a
// pill naming the release, and the star stays in the brand's row while the
// sidebar is collapsed, where the bottom row has room for the brand's icon
// and the theme switch only.
//
// Settings, Appearance, Sidebar chooses between them. The drawer's close
// button is repeated below as upstream draws it, so that file need not change
// its lines; CommunitySidebar.test.jsx fails when the two drift apart. The
// collapse control keeps upstream's name and state, and differs in its looks
// only: it wears the theme switch's face, to stand beside it.

const TOGGLE_CLASS = "tt-sidebar-toggle flex shrink-0 items-center justify-center rounded-lg text-oai-gray-500 dark:text-oai-gray-500 hover:bg-oai-gray-200/60 dark:hover:bg-oai-gray-800 hover:text-oai-gray-900 dark:hover:text-oai-gray-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500";

function CloseButton({ buttonRef, onClose }) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClose}
      aria-label={copy("nav.close_menu")}
      title={copy("nav.close_menu")}
      className={TOGGLE_CLASS}
    >
      <X className="h-4 w-4" strokeWidth={1.75} aria-hidden />
    </button>
  );
}

// The theme switch's face, as ThemePill draws it. The collapse control wears
// the same beside it, where upstream's is a bare glyph in the top corner.
function pillFaceClass(glassChrome) {
  return glassChrome
    ? "border border-gray-500/20 dark:border-gray-500/30 bg-gray-500/[0.04] dark:bg-gray-500/[0.06] backdrop-blur-[2px] text-oai-gray-700 dark:text-oai-gray-300 hover:bg-gray-500/10 dark:hover:bg-gray-500/12 hover:border-gray-500/30 dark:hover:border-gray-500/40 hover:text-oai-black dark:hover:text-white"
    : "border border-oai-gray-200 dark:border-oai-gray-700 text-oai-gray-600 dark:text-oai-gray-400 hover:bg-oai-gray-200/60 dark:hover:bg-oai-gray-800 hover:text-oai-black dark:hover:text-white hover:border-oai-gray-300 dark:hover:border-oai-gray-600";
}

function CollapsePill({ collapsed, onToggleCollapsed, glassChrome = false }) {
  const label = collapsed ? copy("nav.expand") : copy("nav.collapse");
  return (
    <button
      type="button"
      onClick={onToggleCollapsed}
      aria-label={label}
      title={label}
      aria-expanded={!collapsed}
      aria-controls="app-sidebar"
      className="tt-sidebar-toggle inline-flex shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500"
    >
      <span className={cn("tt-sidebar-pill inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors", pillFaceClass(glassChrome))}>
        {collapsed ? (
          <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
        ) : (
          <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
        )}
      </span>
    </button>
  );
}

// The collapse control as the earlier community layout draws it, in the top
// row beside the account: a bare glyph, a square highlight on hover and
// focus, as upstream draws its header button — not the pill the current
// layout puts beside the theme switch at the bottom.
function HeaderCollapseButton({ collapsed, onToggleCollapsed }) {
  const label = collapsed ? copy("nav.expand") : copy("nav.collapse");
  return (
    <button
      type="button"
      onClick={onToggleCollapsed}
      aria-label={label}
      title={label}
      aria-expanded={!collapsed}
      aria-controls="app-sidebar"
      className="tt-sidebar-toggle group flex shrink-0 items-center justify-center text-oai-gray-500 hover:text-oai-gray-900 dark:text-oai-gray-400 dark:hover:text-oai-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500"
    >
      <span className="tt-sidebar-toggle-face flex h-7 w-7 items-center justify-center rounded-lg transition-colors group-hover:bg-black/[0.06] group-active:bg-black/10 dark:group-hover:bg-white/10 dark:group-active:bg-white/[0.14]">
        {collapsed ? (
          <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        ) : (
          <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        )}
      </span>
    </button>
  );
}

// The star where the brand's row has room for it: the icon alone, with neither
// the word nor the count.
function CornerStar({ glassChrome = false }) {
  return (
    <a
      href={`https://github.com/${RELEASE_REPO}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Star on GitHub"
      title="Star on GitHub"
      className="tt-sidebar-star inline-flex shrink-0 items-center rounded-full no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500"
    >
      <span className={cn(utilityPillClass(glassChrome), "w-8 justify-center px-0")}>
        <svg height="12" viewBox="0 0 16 16" width="12" className="shrink-0 fill-current">
          <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
        </svg>
      </span>
    </a>
  );
}

/**
 * The sidebar's body in the community edition's arrangement. It takes what
 * upstream's SidebarBody takes, so the two can stand in for each other.
 */
export function CommunitySidebarBody({
  collapsed: iconsOnly,
  rail = false,
  onToggleCollapsed,
  onItemClick,
  showCloseButton = false,
  onClose,
  closeButtonRef,
  glassChrome = false,
  earlier = false,
}) {
  // A rail uses the compact utility layout even with labels visible.
  const collapsed = rail || iconsOnly;
  const location = useLocation();
  const pathname = location?.pathname || "/";
  const { theme, resolvedTheme, setTheme } = useTheme();
  // Whether a round update button stands under the brand — the pill's own
  // condition — which decides whether its row is drawn at all.
  const { update, enabled: updatesEnabled } = useUpdates();
  const updateWaiting = Boolean(update) && updatesEnabled !== false;
  const listed = useNavGroups();
  const radarSignalCount = useRadarSignalCount();
  // The account's pages stand in the account's own menu, at the bottom in
  // V2 and at the top in V1, and not in the list.
  const navGroups = useMemo(() => {
    return withoutAccountMenuPages(listed);
  }, [listed]);

  // Nav: the pages, as upstream's layout lists them. The same in both
  // community layouts.
  const nav = (
    <nav
      aria-label={copy("nav.nav_label")}
      className="tt-sidebar-nav flex-1 px-2 pb-2 flex flex-col overflow-y-auto"
    >
      <NavigationTabs value={pathname} label={copy("nav.nav_label")}>
        {navGroups.map((group, groupIdx) => (
          <div key={group.id} className="flex flex-col">
            <NavGroupLabel label={group.label} collapsed={collapsed} first={groupIdx === 0} />
            <div className="flex flex-col gap-0.5">
              {group.items
                // Widgets is a macOS-only feature (system widget gallery); hide it in
                // the Windows and Linux apps.
                .filter((item) => !(item.to === "/widgets" && (isNativeWindowsApp() || isNativeLinuxApp())))
                .map((item) => (
                  <NavItem
                    key={item.id}
                    item={item}
                    rail={rail}
                    collapsed={iconsOnly}
                    active={isActive(pathname, location?.search, item)}
                    hasSignal={item.id === "reset-radar" && radarSignalCount > 0}
                    onClick={onItemClick}
                  />
                ))}
            </div>
          </div>
        ))}
      </NavigationTabs>
    </nav>
  );

  if (earlier) {
    // Community V1: the other way up. The account opens the sidebar, with the
    // collapse control beside it (the drawer's close button instead); the
    // pages follow; the brand closes it, with the star, an update naming its
    // version and the theme switch beside it. Collapsed, the brand is the icon
    // alone and the star goes up beside it, the update stays in the bottom
    // row with the theme, and the collapse control goes back to the top.
    return (
      <>
        <div className={cn("tt-sidebar-header flex px-2 pt-2 pb-2", collapsed ? "flex-col items-center" : "items-center gap-1")}>
          <div className={cn("min-w-0", !collapsed && "flex-1")}>
            <SidebarAccountMenu collapsed={collapsed} onNavigate={onItemClick} />
          </div>
          {showCloseButton ? (
            <CloseButton buttonRef={closeButtonRef} onClose={onClose} />
          ) : (
            <HeaderCollapseButton collapsed={iconsOnly} onToggleCollapsed={onToggleCollapsed} />
          )}
        </div>

        {nav}

        <div
          className={cn(
            "tt-sidebar-utilities tt-sidebar-utilities-brand flex shrink-0 flex-col px-2 py-2",
            collapsed ? "items-center gap-1" : "gap-2",
          )}
        >
          <div className={cn("tt-sidebar-brand-row flex w-full items-center", collapsed ? "flex-col" : "gap-1")}>
            <SidebarBrand
              collapsed={collapsed}
              glassChrome={glassChrome}
              className={!collapsed ? "flex-1" : undefined}
            />
            {collapsed && <CornerStar glassChrome={glassChrome} />}
          </div>
          {(!collapsed || showCloseButton) && (
            <div className={cn("tt-sidebar-brand-actions flex w-full items-center gap-1.5", collapsed && "justify-center")}>
              {!collapsed && <StarPill glassChrome={glassChrome} />}
              <div className="tt-sidebar-brand-utilities flex items-center gap-1.5">
                <UpdateVersionPill glassChrome={glassChrome} />
                <ThemePill theme={theme} resolvedTheme={resolvedTheme} onSetTheme={setTheme} glassChrome={glassChrome} />
              </div>
            </div>
          )}
          {collapsed && !showCloseButton && (
            <div className="tt-sidebar-brand-actions flex w-full items-center justify-center gap-1.5">
              <UpdateVersionPill collapsed glassChrome={glassChrome} />
              <ThemePill theme={theme} resolvedTheme={resolvedTheme} onSetTheme={setTheme} glassChrome={glassChrome} />
            </div>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      {/* The brand and the star share the first row, where the collapse control
          stood; an update to install sits under them while there is one, and
          the pages start right after: the top says what this is, and nothing
          else. The drawer has its close button in the star's place, and the
          star as a pill under the brand. */}
      <div className={cn("tt-sidebar-header flex px-2 pt-2 pb-2", collapsed ? "flex-col items-center" : "flex-col gap-0.5")}>
        <div className={cn("tt-sidebar-brand-row flex w-full items-center", collapsed ? "flex-col" : "gap-1")}>
          <SidebarBrand
            collapsed={collapsed}
            glassChrome={glassChrome}
            className={!collapsed ? "flex-1" : undefined}
          />
          {showCloseButton ? (
            <CloseButton buttonRef={closeButtonRef} onClose={onClose} />
          ) : (
            <CornerStar glassChrome={glassChrome} />
          )}
        </div>
        {(showCloseButton || updateWaiting) && (
          <div className={cn("tt-sidebar-brand-actions flex w-full items-center gap-1.5", collapsed && "justify-center")}>
            {showCloseButton && <StarPill glassChrome={glassChrome} />}
            <UpdatesPill />
          </div>
        )}
      </div>

      {nav}

      {/* Bottom: the account, the collapse control and the theme on one row, so
          the top stays the brand's; an update to install joins the row as a
          round green button while there is one. */}
      <div
        className={cn(
          "tt-sidebar-utilities flex shrink-0 items-center px-2 py-2",
          collapsed ? "flex-col justify-center gap-2" : "gap-2",
        )}
      >
        <div className={cn("min-w-0", !collapsed && "flex-1")}>
          <SidebarAccountMenu collapsed={collapsed} onNavigate={onItemClick} />
        </div>
        {showCloseButton ? null : (
          <CollapsePill collapsed={iconsOnly} onToggleCollapsed={onToggleCollapsed} glassChrome={glassChrome} />
        )}
        <ThemePill theme={theme} resolvedTheme={resolvedTheme} onSetTheme={setTheme} glassChrome={glassChrome} />
      </div>
    </>
  );
}

/**
 * The body the layout in use draws. It is one component of its own around the
 * two, so that changing the choice replaces the body whole rather than
 * changing the hooks a mounted one runs.
 */
export function LayoutSidebarBody(props) {
  const [layout] = useSidebarLayout();
  if (!isCommunityLayout(layout)) return <SidebarBody {...props} />;
  // The two community layouts run the same hooks; which one is drawn is a
  // property of the same component, so switching between them keeps its state.
  return <CommunitySidebarBody {...props} earlier={layout === COMMUNITY_V1_LAYOUT} />;
}

/**
 * The phone's top bar names the app the way the sidebar in use does: with the
 * community edition's mark in either of its layouts, as upstream drew it
 * otherwise.
 */
export function TopBarBrand() {
  const [layout] = useSidebarLayout();
  if (isCommunityLayout(layout)) {
    return <SidebarBrand className="shrink-0" />;
  }
  return (
    <Link
      to="/landing"
      className="flex items-center gap-2 no-underline hover:opacity-80 transition-opacity"
      aria-label={copy("shared.app_name")}
    >
      <img src="/app-icon.png" alt="" width={24} height={24} className="rounded-md" />
      <span className="text-sm font-semibold text-oai-black dark:text-oai-white">
        {copy("shared.app_name")}
      </span>
    </Link>
  );
}
