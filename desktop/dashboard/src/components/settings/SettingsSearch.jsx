import React, { useEffect, useId, useRef, useState } from "react";
import { CornerDownLeft, Search, X } from "lucide-react";
import { copy } from "../../lib/copy";
import { isNativeWindowsApp } from "../../lib/native-bridge.js";

// Index the translated names of settings, never the values entered by the user.
// A blank view opens the section's default, just like a click in the rail.
function destinations({ native, local, hasServer, signedIn }) {
  const windows = isNativeWindowsApp() || native.settings?.platform === "windows";
  return {
    appearance: [
      ["", "settings.appearance.view.palette", "settings.theme.style.title",
        "settings.theme.style.material", "settings.theme.style.standard",
        "settings.appearance.theme.light", "settings.appearance.theme.dark", "settings.appearance.theme.system",
        "settings.theme.accent", "settings.theme.tone", "settings.theme.custom_title",
        "settings.theme.import", "settings.theme.export", "settings.theme.io_title"],
      ["glass", "settings.appearance.view.glass", "settings.appearance.glass.label",
        "settings.theme.look.surfaces", "settings.theme.look.backdrop_dunes", "settings.theme.look.transparency", "settings.theme.look.blur",
        "settings.theme.look.liquid", "settings.theme.look.backdrop", "settings.theme.look.radius"],
      ["theme", "settings.appearance.view.theme", "settings.appearance.language.label",
        "settings.usage.layout", "settings.usage.toolbar", "settings.usage.classic", "usage.overview.tablist_aria",
        "settings.usage.density", "settings.usage.standard", "settings.usage.compact", "settings.usage.list",
        "settings.appearance.currency.label", "settings.appearance.overview_period.label",
        "settings.appearance.token_format.label", "settings.appearance.token_unit.label",
        "settings.appearance.token_grouping.label"],
      ["sidebar", "settings.appearance.view.sidebar", "settings.appearance.sidebar.label",
        "settings.appearance.sidebar_layout.label", "settings.appearance.sidebar.items"],
      native.available && !windows && ["alerts", "settings.appearance.view.alerts",
        "settings.menubar.toastOnReset", "settings.menubar.confettiOnReset"],
    ],
    "native-app": [["", null,
      !windows && "settings.menubar.appearance",
      native.settings?.launchAtLoginSupported !== false && "settings.menubar.launchAtLogin",
      native.settings?.launchSilentlySupported !== false && "settings.menubar.silentStart"]],
    limits: [
      ["", "settings.limits.view.display", "limits.settings.display_mode_label",
        "settings.limits.showSubscriptions", "limits.settings.hideUnconnected"],
      local && ["custom", "settings.limits.view.custom"],
      ["providers", "settings.limits.providers"],
    ],
    prices: [["", null, "settings.prices.title", "settings.prices.rules.title", "settings.model_groups.title"]],
    "local-data": [["", null, "settings.local_data.import", "settings.local_data.export",
      "settings.local_data.sources", native.available && "settings.menubar.syncNow",
      windows && "settings.local_data.wsl.title"]],
    account: [
      ["", null, !signedIn && "settings.account.signIn"],
      signedIn && ["profile", "settings.account.view.profile"],
    ],
    cloud: [
      hasServer && ["", "settings.cloud.view.server"],
      ["account", "settings.cloud.view.account"],
      ["tools", "settings.cloud.view.tools", "settings.account.cloudSync"],
    ],
    network: [["", null, "settings.network.mode.label", "settings.network.host.label", "settings.network.port.label"]],
    labs: [["", null, "settings.labs.qpd.label", "settings.labs.sessions.label",
      native.settings?.dynamicIslandSupported && "settings.labs.island.label"]],
    about: [
      ["", null],
      ["updates", "settings.about.view.updates", "settings.update.enabled.label", "settings.update.auto.label",
        "settings.update.channel.label", "settings.update.interval.label", "settings.update.whatsNew.label",
        "settings.menubar.checkUpdates"],
      ["features", "settings.about.view.features"],
      ["pulls", "settings.about.view.pulls"],
      ["roadmap", "settings.about.view.roadmap"],
    ],
  };
}

const normalize = (text) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");

function findPages(query, sections, availability) {
  const pages = destinations(availability);
  const results = [];
  for (const { id, label, Icon } of sections) {
    for (const [view, title, ...keys] of pages[id].filter(Boolean)) {
      const page = title ? copy(title) : label;
      const names = [page, ...keys.filter(Boolean).map((key) => copy(key))];
      if (!view) names.push(label);
      // Prefer an exact row name over a partial page match. Return each page once.
      const exact = names.find((name) => normalize(name) === query);
      const match = exact || names.find((name) => normalize(name).includes(query));
      if (!match) continue;
      const path = [...new Set([label, page])].filter((name) => name !== match);
      results.push({ id, view, Icon, match, path: path.join(" / "), exact: Boolean(exact) });
    }
  }
  return results.sort((a, b) => Number(b.exact) - Number(a.exact));
}

export function SettingsSearch({ sections, onSelect, ...availability }) {
  const input = useRef(null);
  const listId = useId();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const [index, setIndex] = useState(0);
  const query = normalize(text);
  const open = focused && Boolean(query);
  const results = open ? findPages(query, sections, availability) : [];
  const active = Math.min(index, results.length - 1);
  const optionId = (i) => `${listId}-${i}`;

  useEffect(() => {
    function shortcut(event) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey) return;
      if (event.metaKey || event.ctrlKey || event.key !== "/") return;
      if (event.target?.closest?.('input, textarea, select, [contenteditable], [role="textbox"]')) return;
      if (document.querySelector('[aria-modal="true"], dialog[open]')) return;
      event.preventDefault();
      input.current?.focus();
      input.current?.select();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  function change(next) {
    setText(next);
    setIndex(0);
  }

  function choose({ id, view, match }) {
    change("");
    input.current?.blur();
    onSelect(id, view, match);
  }

  function handleKey(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (text) change("");
      else input.current.blur();
    } else if (results.length && event.key === "Enter") {
      event.preventDefault();
      choose(results[active]);
    } else if (results.length && ["ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      const next = (active + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
      setIndex(next);
      document.getElementById(optionId(next))?.scrollIntoView?.({ block: "nearest" });
    }
  }

  const label = copy("settings.search.label");
  return (
    <div className="tt-settings-search flex min-w-0 items-center gap-2 rounded-xl border border-oai-gray-200 bg-white/80 px-3 text-oai-gray-500 dark:border-oai-gray-700 dark:bg-oai-gray-900/80 dark:text-oai-gray-400">
      <Search size={16} className="shrink-0" aria-hidden />
      <input
        ref={input}
        role="combobox"
        autoComplete="off"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={active >= 0 ? optionId(active) : undefined}
        aria-keyshortcuts="/"
        placeholder={label}
        value={text}
        onChange={(event) => change(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={handleKey}
        className="h-10 w-full min-w-0 bg-transparent text-sm text-oai-gray-900 outline-none placeholder:text-oai-gray-500 dark:text-white dark:placeholder:text-oai-gray-400"
      />
      {text ? (
        <button type="button" aria-label={copy("settings.search.clear")} className="-mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-lg"
          onMouseDown={(event) => event.preventDefault()} onClick={() => { change(""); input.current.focus(); }}>
          <X size={15} aria-hidden />
        </button>
      ) : (
        <kbd aria-hidden className="whitespace-nowrap rounded-md border border-oai-gray-200 px-1.5 py-0.5 font-sans text-[11px] dark:border-oai-gray-700">
          /
        </kbd>
      )}
      {open && (
        <div className="tt-settings-results absolute right-0 z-30 overflow-y-auto overscroll-contain rounded-xl border border-oai-gray-200 bg-white p-1.5 shadow-xl dark:border-oai-gray-700 dark:bg-oai-gray-900">
          <ul role="listbox" id={listId} aria-label={label}>
            {results.map(({ id, view, Icon, match, path }, i) => (
              <li key={id + "/" + view} id={optionId(i)} role="option" aria-selected={active === i}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm"
                onMouseDown={(event) => event.preventDefault()} onMouseMove={() => setIndex(i)} onClick={() => choose(results[i])}>
                <Icon size={17} className="shrink-0" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-oai-gray-900 dark:text-oai-gray-100">{match}</div>
                  {path && <div className="mt-0.5 text-xs">{path}</div>}
                </div>
                {active === i && <CornerDownLeft size={15} className="shrink-0" aria-hidden />}
              </li>
            ))}
          </ul>
          {!results.length && <p role="status" className="px-3 py-4 text-sm">{copy("settings.search.empty")}</p>}
        </div>
      )}
    </div>
  );
}
