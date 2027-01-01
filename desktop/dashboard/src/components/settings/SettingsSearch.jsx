import React, { useEffect, useId, useRef, useState } from "react";
import { CornerDownLeft, Search, X } from "lucide-react";
import { copy } from "../../lib/copy";
import { useMaterialDesktop } from "../../hooks/use-interface-style.js";
import { findSettings } from "./settings-index.js";

export function SettingsSearch({ sections, onSelect, ...availability }) {
  const input = useRef(null);
  const listId = useId();
  const resultsBox = useRef(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const material = useMaterialDesktop();
  const [index, setIndex] = useState(0);
  const results = open ? findSettings(text, sections, { ...availability, material }) : [];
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
    if (resultsBox.current) resultsBox.current.scrollTop = 0;
  }

  function choose({ id, view, target }) {
    setOpen(false);
    change("");
    input.current?.blur();
    onSelect(id, view, target);
  }

  function handleKey(event) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (open || text) {
        change("");
        setOpen(false);
      } else input.current.blur();
    } else if (!open && event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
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
        title={label}
        placeholder={label}
        value={text}
        onChange={(event) => { change(event.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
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
        <div ref={resultsBox} className="tt-settings-results absolute right-0 z-30 overflow-y-auto overscroll-contain rounded-xl border border-oai-gray-200 bg-white p-1.5 shadow-xl dark:border-oai-gray-700 dark:bg-oai-gray-900">
          {!text.trim() && (
            <div className="px-3 pt-2 pb-1 text-xs font-medium">{copy("settings.search.quick")}</div>
          )}
          <ul role="listbox" id={listId} aria-label={label}>
            {results.map(({ id, view, Icon, match, path }, i) => (
              <li key={id + "/" + view + "/" + match} id={optionId(i)} role="option" aria-selected={active === i}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm"
                onMouseDown={(event) => event.preventDefault()} onMouseMove={() => { if (i !== active) setIndex(i); }} onClick={() => choose(results[i])}>
                <span className="tt-search-symbol" aria-hidden="true"><Icon size={17} /></span>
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
