import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { LogIn } from "lucide-react";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { useLocale } from "../../hooks/useLocale.js";
import { useInsforgeAuth } from "../../contexts/InsforgeAuthContext.jsx";
import { useLoginModal } from "../../contexts/LoginModalContext.jsx";
import { InsforgeUserHeaderControls } from "../../components/InsforgeUserHeaderControls.jsx";
import { accountMenuPages } from "../../lib/sidebar-account-menu.js";
import { getNavGroups, isActive } from "./Sidebar.jsx";

// An entry of the menu, drawn as the theme's menu draws its own.
const ENTRY = "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-oai-brand-500";
const ENTRY_OPEN = "bg-oai-gray-100 text-oai-black dark:bg-oai-gray-800 dark:text-white";
const ENTRY_REST = "text-oai-gray-600 hover:bg-oai-gray-50 hover:text-oai-black dark:text-oai-gray-400 dark:hover:bg-oai-gray-800/60 dark:hover:text-white";

/**
 * The account at the bottom of the sidebar, and the menu it opens: the pages
 * that stand nowhere else in the community edition's layout — the profile,
 * the achievements and the settings — over the way in for a reader who is not
 * signed in yet, who has no profile to open until then. It opens upward, as
 * the theme's menu does, and is drawn lit while one of its pages is open, as
 * a page of the list would be.
 */
export function SidebarAccountMenu({ collapsed = false, onNavigate }) {
  // No provider, no account to sign in to: the way in is left out of the menu then.
  const { enabled, signedIn, displayName } = useInsforgeAuth() || {};
  const { openLoginModal } = useLoginModal();
  const navigate = useNavigate();
  const location = useLocation();
  const { resolvedLocale } = useLocale();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const menuRef = useRef(null);
  const focusFirst = useRef(false);
  // Which way the menu opens: downward under the account where there is room
  // below it (community V1 puts the account at the top), upward where there
  // is not (community V2 and the original layout put it at the bottom).
  // Measured when it opens, so the menu is never drawn outside the window.
  const [opensDown, setOpensDown] = useState(false);
  // How the control was last worked at: from the keys, a menu opens with the
  // reader in it; from a pointer, it opens beside where the pointer is.
  const fromKeyboard = useRef(false);

  // copy() is read in there, so the pages are asked for again when the language changes.
  const defaults = useMemo(() => getNavGroups(), [resolvedLocale]);
  const pages = useMemo(() => accountMenuPages(defaults), [defaults]);
  // The profile is the account's: until there is one signed in, the way in stands in its place.
  const entries = useMemo(() => pages.filter((item) => signedIn || item.id !== "account"), [pages, signedIn]);
  const pathname = location?.pathname || "/";
  const pageOpen = pages.some((item) => isActive(pathname, location?.search, item));

  const trigger = () => wrapRef.current?.querySelector("button") ?? null;
  const close = () => {
    setOpen(false);
    // The reader was in the menu, which is about to be gone: back to what opened it.
    trigger()?.focus();
  };

  const press = () => {
    const next = !open;
    setOpen(next);
    // Opened from the keyboard, the first entry is where the reader is.
    focusFirst.current = next && fromKeyboard.current;
  };

  // The menu is placed after every render it is open for: the account sits at
  // the top in community V1 and at the bottom in the other layouts, and the
  // window can be resized while the menu is open. Room below the account
  // decides the direction; the measurement is the menu's own height.
  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const wrap = wrapRef.current;
      const menu = menuRef.current;
      if (!wrap || !menu) return;
      const rect = wrap.getBoundingClientRect();
      const height = menu.offsetHeight || 0;
      const gap = 8; // the mb-2 / mt-2 of the menu, in pixels
      const below = window.innerHeight - rect.bottom - gap;
      const above = rect.top - gap;
      // Downward when what is below holds the menu, or when below is the
      // roomier side; upward when only above fits.
      const roomBelow = { fits: below >= height, room: below };
      const roomAbove = { fits: above >= height, room: above };
      let down = roomBelow.fits;
      if (!roomBelow.fits) down = roomAbove.fits ? false : roomBelow.room >= roomAbove.room;
      setOpensDown((was) => (was === down ? was : down));
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, signedIn, displayName, entries]);

  useEffect(() => {
    if (!open) return;
    if (focusFirst.current) {
      focusFirst.current = false;
      wrapRef.current?.querySelector('[role="menuitem"]')?.focus();
    }
    const onDoc = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  // The page changed, by the menu or by something else: the menu was open on the page that is gone.
  useEffect(() => {
    setOpen(false);
  }, [location?.key]);

  const go = (item) => {
    close();
    navigate(item.to);
    onNavigate?.();
  };

  const onKeyDown = (event) => {
    if (!open) return;
    if (event.key === "Escape") {
      // Not the drawer's Escape: that one closes the drawer, and only the menu is to close here.
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === "Tab") {
      // Focus goes on from the control, not from an entry that is about to be gone.
      setOpen(false);
      trigger()?.focus();
      return;
    }
    const drawn = [...wrapRef.current.querySelectorAll('[role="menuitem"]')];
    const at = drawn.indexOf(document.activeElement);
    const last = drawn.length - 1;
    let to = null;
    if (event.key === "ArrowDown") to = at < 0 ? 0 : (at + 1) % drawn.length;
    else if (event.key === "ArrowUp") to = at < 0 ? last : (at - 1 + drawn.length) % drawn.length;
    else if (event.key === "Home") to = 0;
    else if (event.key === "End") to = last;
    if (to === null) return;
    event.preventDefault();
    drawn[to]?.focus();
  };

  return (
    <div
      ref={wrapRef}
      className={cn("tt-sidebar-account relative min-w-0", pageOpen && "rounded-md bg-oai-gray-200/70 dark:bg-oai-gray-800")}
      onKeyDown={(event) => {
        fromKeyboard.current = true;
        onKeyDown(event);
      }}
      onPointerDownCapture={() => {
        fromKeyboard.current = false;
      }}
      onMouseDownCapture={() => {
        fromKeyboard.current = false;
      }}
    >
      <InsforgeUserHeaderControls
        variant="sidebar"
        collapsed={collapsed}
        onPress={press}
        expanded={open}
      />
      {open && (
        <div
          ref={menuRef}
          role="menu"
          data-tt-surface="float"
          aria-label={copy("nav.account")}
          className={cn(
            "absolute left-0 z-50 w-44 max-h-[60vh] overflow-y-auto rounded-xl border border-oai-gray-200 bg-white p-1.5 shadow-lg dark:border-oai-gray-800 dark:bg-oai-gray-900",
            opensDown ? "top-full mt-2" : "bottom-full mb-2",
          )}
        >
          {signedIn && displayName && (
            <div className="truncate px-3 pb-1 pt-0.5 text-[11px] text-oai-gray-500 dark:text-oai-gray-400">{displayName}</div>
          )}
          {enabled && !signedIn ? (
            <button
              type="button"
              role="menuitem"
              className={cn(ENTRY, ENTRY_REST)}
              onClick={() => {
                close();
                openLoginModal();
                onNavigate?.();
              }}
            >
              <LogIn className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>{copy("header.auth.sign_in_aria")}</span>
            </button>
          ) : null}
          {entries.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, location?.search, item);
            return (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                aria-current={active ? "page" : undefined}
                className={cn(ENTRY, active ? ENTRY_OPEN : ENTRY_REST)}
                onClick={() => go(item)}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>{item.id === "account" ? copy("nav.account_menu.profile") : item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
