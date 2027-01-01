// Generated from xiufengsun/TokenTracker 49dcde43caaa417056cbe1785798eb6ef8d42f20 (MIT).
// See desktop/scripts/sync-official-sidebar.cjs for the local integration points.
import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Monitor, Moon, PanelLeft, Sun, X } from "lucide-react";
import { InsforgeUserHeaderControls } from "../../components/InsforgeUserHeaderControls.jsx";
import { githubStarPresentation, useGithubStar } from "../../hooks/useGithubStar.js";
import { useTheme } from "../../hooks/useTheme.js";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { RELEASE_REPO } from "../../lib/release-repo";
import { useGlass } from "../foundation/AppearanceProvider.jsx";
import { Control, GLASS_GROUP_TINT, NavigationTab, NavigationTabs } from "./GlassControls.jsx";
import { isActive, useNavGroups, useRadarSignalCount, UpdatesPill as SidebarUpdatePill } from "./Sidebar.jsx";

function NavGroupLabel({ label, collapsed, first }) {
  if (collapsed) {
    if (first) return null;
    return <div className="mx-2 my-2 h-px bg-oai-gray-200/70 dark:bg-oai-gray-800/70" aria-hidden />;
  }
  return (
    <div
      className={cn(
        "px-3 pb-1 text-[10px] uppercase tracking-wider text-oai-gray-600 dark:text-oai-gray-400",
        first ? "pt-2" : "pt-4",
      )}
    >
      {label}
    </div>
  );
}

function NavItem({ item, collapsed, active, hasSignal = false, onClick }) {
  const Icon = item.icon;
  const showSignal = hasSignal && !active;
  const signalAria = showSignal ? copy("radar.sidebar.active_aria") : "";
  return (
    <NavigationTab
      as={Link}
      active={active}
      to={item.to}
      onClick={onClick}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? (showSignal ? `${item.label}, ${signalAria}` : item.label) : undefined}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] no-underline transition-colors",
        collapsed && "justify-center px-0 py-2",
        active
          ? "bg-oai-gray-200/70 text-oai-black font-medium dark:bg-oai-gray-800 dark:text-white"
          : "text-oai-gray-600 dark:text-oai-gray-400 hover:bg-oai-gray-200/50 hover:text-oai-black dark:hover:bg-oai-gray-800/60 dark:hover:text-white",
      )}
    >
      <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
        <Icon className="h-[15px] w-[15px]" aria-hidden />
        {collapsed && showSignal ? (
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 flex h-2 w-2"
          >
            <span className="absolute inline-flex h-full w-full animate-ping motion-reduce:hidden rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
        ) : null}
      </span>
      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
      {!collapsed && showSignal ? (
        <span
          aria-hidden="true"
          className="relative flex h-2 w-2 shrink-0"
        >
          <span className="absolute inline-flex h-full w-full animate-ping motion-reduce:hidden rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>
      ) : null}
      {showSignal ? <span className="sr-only">{signalAria}</span> : null}
    </NavigationTab>
  );
}

function StarPill({ repo = RELEASE_REPO, glassChrome = false }) {
  const { stars, starred, starring, fallbackLinkNeeded, handleStarClick } = useGithubStar(repo);
  const { countOnly, label, ariaLabel } = githubStarPresentation({
    starred,
    stars,
    fallbackLinkNeeded,
  });

  return (
    <a
      href={`https://github.com/${repo}`}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleStarClick}
      aria-busy={starring || undefined}
      aria-label={ariaLabel}
      title={ariaLabel}
      className="tt-sidebar-star inline-flex shrink-0 items-center rounded-full no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500"
    >
      <Control as="span" className={cn(
        "tt-sidebar-pill inline-flex items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors",
        starring && "opacity-70",
        glassChrome
          ? "border border-gray-500/20 dark:border-gray-500/30 bg-gray-500/[0.04] dark:bg-gray-500/[0.06] backdrop-blur-[2px] text-oai-gray-700 dark:text-oai-gray-200 hover:bg-gray-500/10 dark:hover:bg-gray-500/12 hover:border-gray-500/30 dark:hover:border-gray-500/40 hover:text-oai-black dark:hover:text-white"
          : "border border-oai-gray-200 dark:border-oai-gray-700 text-oai-gray-600 dark:text-oai-gray-200 hover:bg-oai-gray-200/60 dark:hover:bg-oai-gray-800 hover:text-oai-black dark:hover:text-white hover:border-oai-gray-300 dark:hover:border-oai-gray-600",
      )}>
      <svg height="12" viewBox="0 0 16 16" width="12" className="shrink-0 fill-current" aria-hidden="true">
        <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
      </svg>
      {countOnly ? (
        <span className="tabular-nums">{label}</span>
      ) : (
        <>
          <span>{label}</span>
          {stars !== null && (
            <span className="text-[10px] text-oai-gray-500 dark:text-oai-gray-300 tabular-nums">
              {stars}
            </span>
          )}
        </>
      )}
      </Control>
    </a>
  );
}

/**
 * Compact theme control with a larger, transparent pointer target.
 * The popover opens upward from the sidebar footer.
 */
function ThemePill({ theme, resolvedTheme, onSetTheme, glassChrome = false }) {
  const kit = useGlass();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const ActiveIcon = resolvedTheme === "dark" ? Moon : Sun;
  const themeOptions = [
    { value: "light", label: copy("settings.appearance.theme.light"), Icon: Sun },
    { value: "dark", label: copy("settings.appearance.theme.dark"), Icon: Moon },
    { value: "system", label: copy("settings.appearance.theme.system"), Icon: Monitor },
  ];

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (kit && typeof HTMLElement.prototype.showPopover === "function") {
    return (
      <kit.GlassMenu>
        <kit.GlassButtonGroup aria-label={copy("settings.appearance.theme.label")} size="sm" className={`tt-glass-surface ${GLASS_GROUP_TINT}`}>
          <kit.GlassMenuTrigger asChild>
            <kit.GlassButtonGroupItem
              aria-label={copy("settings.appearance.theme.label")}
              title={copy("settings.appearance.theme.label")}
              className="!px-0"
            >
              <ActiveIcon aria-hidden />
            </kit.GlassButtonGroupItem>
          </kit.GlassMenuTrigger>
        </kit.GlassButtonGroup>
        <kit.GlassMenuContent side="top" align="start">
          <kit.GlassMenuRadioGroup value={theme} onValueChange={onSetTheme}>
            {themeOptions.map(({ value, label, Icon }) => (
              <kit.GlassMenuRadioItem key={value} value={value} closeOnSelect className="!h-8 !text-sm">
                <Icon aria-hidden />
                {label}
              </kit.GlassMenuRadioItem>
            ))}
          </kit.GlassMenuRadioGroup>
        </kit.GlassMenuContent>
      </kit.GlassMenu>
    );
  }

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-label={copy("settings.appearance.theme.label")}
        aria-expanded={open}
        aria-haspopup="menu"
        title={copy("settings.appearance.theme.label")}
        onClick={() => setOpen((o) => !o)}
        className="tt-sidebar-theme inline-flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500"
      >
        <span className={cn(
          "tt-sidebar-pill tt-sidebar-theme-face inline-flex items-center justify-center rounded-full transition-colors",
          glassChrome
            ? "border border-gray-500/20 dark:border-gray-500/30 bg-gray-500/[0.04] dark:bg-gray-500/[0.06] backdrop-blur-[2px] text-oai-gray-700 dark:text-oai-gray-300 hover:bg-gray-500/10 dark:hover:bg-gray-500/12 hover:border-gray-500/30 dark:hover:border-gray-500/40 hover:text-oai-black dark:hover:text-white"
            : "border border-oai-gray-200 dark:border-oai-gray-700 text-oai-gray-600 dark:text-oai-gray-400 hover:bg-oai-gray-200/60 dark:hover:bg-oai-gray-800 hover:text-oai-black dark:hover:text-white hover:border-oai-gray-300 dark:hover:border-oai-gray-600",
        )}>
        <ActiveIcon className="h-3.5 w-3.5" aria-hidden />
        </span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute bottom-full left-0 mb-2 z-50 min-w-[140px] py-1 rounded-lg border border-oai-gray-200 dark:border-oai-gray-800 bg-white dark:bg-oai-gray-900 shadow-lg"
        >
          {themeOptions.map(({ value, label, Icon }) => {
            const active = theme === value;
            return (
              <button
                key={value}
                type="button"
                role="menuitem"
                onClick={() => { onSetTheme(value); setOpen(false); }}
                className={cn(
                  "flex w-full items-center gap-2.5 px-3 py-1.5 text-[13px] transition-colors",
                  active
                    ? "text-oai-black dark:text-white bg-oai-gray-100 dark:bg-oai-gray-800"
                    : "text-oai-gray-600 dark:text-oai-gray-400 hover:bg-oai-gray-50 dark:hover:bg-oai-gray-800/60 hover:text-oai-black dark:hover:text-white",
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Sidebar header action. The button keeps a 44px target, while hover and focus
 * are drawn on a 28px face so the highlight stays lighter than a nav row.
 */
function HeaderButton({ buttonRef, Icon, label, className, ...props }) {
  return (
    <button
      {...props}
      ref={buttonRef}
      type="button"
      aria-label={label}
      title={label}
      className={cn("tt-sidebar-toggle group flex shrink-0 items-center justify-center text-oai-gray-500 hover:text-oai-gray-900 dark:text-oai-gray-400 dark:hover:text-oai-gray-200", className)}
    >
      <span className="tt-sidebar-toggle-face flex h-7 w-7 items-center justify-center rounded-lg transition-colors group-hover:bg-black/[0.06] group-active:bg-black/10 dark:group-hover:bg-white/10 dark:group-active:bg-white/[0.14]">
        <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden />
      </span>
    </button>
  );
}

export function SidebarBody({
  collapsed,
  onToggleCollapsed,
  onItemClick,
  showCloseButton = false,
  onClose,
  closeButtonRef,
  glassChrome = false,
}) {
  const location = useLocation();
  const pathname = location?.pathname || "/";
  const { theme, resolvedTheme, setTheme } = useTheme();
  const navGroups = useNavGroups();
  const radarSignalCount = useRadarSignalCount();

  return (
    <>
      {/* Keep navigation sizing beside the identity instead of mixing it with utility links. */}
      <div className={cn("tt-sidebar-header flex px-2 pt-2 pb-2", collapsed ? "flex-col items-center" : "items-center gap-1")}>
        <div className={cn("min-w-0", !collapsed && "flex-1")}>
          <InsforgeUserHeaderControls
            variant="sidebar"
            collapsed={collapsed}
            onAfterAction={onItemClick}
          />
        </div>
        {showCloseButton ? (
          <HeaderButton
            buttonRef={closeButtonRef}
            Icon={X}
            onClick={onClose}
            label={copy("nav.close_menu")}
          />
        ) : (
          <HeaderButton
            Icon={PanelLeft}
            onClick={onToggleCollapsed}
            label={collapsed ? copy("nav.expand") : copy("nav.collapse")}
            aria-expanded={!collapsed}
            aria-controls="app-sidebar"
            className={collapsed ? undefined : "-mr-1"}
          />
        )}
      </div>

      {/* Nav */}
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
                  .map((item) => (
                    <NavItem
                      key={item.id}
                      item={item}
                      collapsed={collapsed}
                      active={isActive(pathname, location.search, item)}
                      hasSignal={item.id === "reset-radar" && radarSignalCount !== 0}
                      onClick={onItemClick}
                    />
                  ))}
              </div>
            </div>
          ))}
        </NavigationTabs>
      </nav>

      {/* Bottom: theme and GitHub utilities share a compact visual height. */}
      <SidebarUpdatePill collapsed={collapsed} />
      <div
        className={cn(
          "tt-sidebar-utilities flex items-center px-2 py-2",
          collapsed ? "flex-col justify-center gap-2" : "justify-between gap-2",
        )}
      >
        <ThemePill theme={theme} resolvedTheme={resolvedTheme} onSetTheme={setTheme} glassChrome={glassChrome} />
        {!collapsed && <StarPill glassChrome={glassChrome} />}
      </div>
    </>
  );
}
