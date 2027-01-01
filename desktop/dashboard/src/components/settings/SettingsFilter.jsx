import React, { useRef } from "react";
import { Search, X } from "lucide-react";
import { copy } from "../../lib/copy";

// Filtering a list inside a form must never submit the surrounding form.
export function SettingsFilter({ label, value, onChange, inputRef, className = "" }) {
  const localRef = useRef(null);
  const ref = inputRef || localRef;
  function clear() {
    onChange("");
    ref.current?.focus();
  }
  function onKeyDown(event) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter") event.preventDefault();
    if (event.key === "Escape" && value) {
      event.preventDefault();
      event.stopPropagation();
      clear();
    }
  }
  return (
    <div data-settings-label={label} className={["tt-settings-filter", className].filter(Boolean).join(" ")}>
      <Search size={15} aria-hidden />
      <input
        type="search"
        ref={ref}
        value={value}
        aria-label={label}
        placeholder={label}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
      />
      {value && (
        <button type="button" aria-label={copy("settings.search.clear")} onClick={clear}>
          <X size={15} aria-hidden />
        </button>
      )}
    </div>
  );
}
