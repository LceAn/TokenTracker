import { useSyncExternalStore } from "react";

// Validated local preferences, shared across mounted panels and browser windows.
export function preference(key, options) {
  let temporary;
  function read() {
    if (temporary) return temporary;
    try {
      const value = window.localStorage.getItem(key);
      if (options.includes(value)) return value;
    } catch { /* storage may be disabled */ }
    return options[0];
  }
  function subscribe(notify) {
    function sync(event) {
      if (event.key !== key && event.key !== null) return;
      temporary = undefined;
      notify();
    }
    window.addEventListener("storage", sync);
    window.addEventListener(key, notify);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(key, notify);
    };
  }
  function set(value) {
    if (!options.includes(value)) return;
    try {
      window.localStorage.setItem(key, value);
      temporary = undefined;
    } catch {
      temporary = value;
    }
    window.dispatchEvent(new Event(key));
  }
  return function usePreference() {
    return [useSyncExternalStore(subscribe, read, () => options[0]), set];
  };
}
