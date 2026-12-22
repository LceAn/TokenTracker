import { useEffect, useState } from "react";

// This fork: whether the page is read at a phone's width, where the
// comparison table shows one column at a time, picked from the cards above
// it; the whole table would not fit. Shared by the site's /features and
// /about, which both hold the table.
const PHONE = "(max-width: 47.99rem)";

export function useNarrowScreen() {
  const [narrow, setNarrow] = useState(() => typeof window === "undefined" || typeof window.matchMedia !== "function" ? false : window.matchMedia(PHONE).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const media = window.matchMedia(PHONE);
    const onChange = () => setNarrow(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return narrow;
}
