import { useSyncExternalStore } from "react";

// Layout and density belong to this device. Switching colour themes or
// importing somebody else's palette must not move the user's controls.
function preference(key, options) {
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

export const useUsageLayout = preference("tt.usageLayout.v1", ["classic", "toolbar"]);
export const useModelDensity = preference("tt.modelDensity.v1", ["standard", "compact", "list"]);

// Each switch has its own key, so changing the card layout never resets the
// selected measurements. A shared subscription keeps previews and usage in sync.
const useIdentity = preference("tt.modelIdentity.v1", ["both", "logo", "name"]);
const useSize = preference("tt.modelIconSize.v1", ["auto", "small", "large"]);
const useShare = preference("tt.modelShare.v1", ["on", "off"]);
const useTokens = preference("tt.modelTokens.v1", ["on", "off"]);
const useCost = preference("tt.modelCost.v1", ["on", "off"]);
const useBar = preference("tt.modelBar.v1", ["off", "on"]);

export function useModelCards() {
  const [density, setDensity] = useModelDensity();
  const [identity, setIdentity] = useIdentity();
  const [size, setSize] = useSize();
  const [share, setShare] = useShare();
  const [tokens, setTokens] = useTokens();
  const [cost, setCost] = useCost();
  const [bar, setBar] = useBar();
  const options = {
    density, identity, size, share: share === "on", tokens: tokens === "on",
    cost: cost === "on", bar: bar === "on",
  };
  const setFields = { share: setShare, tokens: setTokens, cost: setCost, bar: setBar };
  function toggle(field) {
    setFields[field](options[field] ? "off" : "on");
  }
  function iconsOnly() {
    setIdentity("logo");
    setShare("off");
    setTokens("off");
    setCost("off");
    setBar("off");
  }
  function reset() {
    setDensity("standard");
    setIdentity("both");
    setSize("auto");
    setShare("on");
    setTokens("on");
    setCost("on");
    setBar("off");
  }
  return { options, setDensity, setIdentity, setSize, toggle, iconsOnly, reset };
}
