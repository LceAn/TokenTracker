import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { NAVIGATION_EVENT } from "../lib/navigation-request.js";

/**
 * This fork: carries what asks the app to go somewhere (requestNavigation)
 * to the router. Mounted once, inside the app's own tree where the router is.
 */
export function useNavigationRequests() {
  const navigate = useNavigate();
  useEffect(() => {
    const go = (event) => {
      const to = event.detail?.to;
      if (typeof to === "string" && to.startsWith("/")) navigate(to);
    };
    window.addEventListener(NAVIGATION_EVENT, go);
    return () => window.removeEventListener(NAVIGATION_EVENT, go);
  }, [navigate]);
}
