import { useEffect, useState } from "react";
import { useInsforgeAuth } from "../contexts/InsforgeAuthContext.jsx";
import { getUserBadges } from "../lib/api";
import { readWithheld } from "../lib/badge-withheld.js";
import { isMockEnabled } from "../lib/mock-data";

// This fork: the badges an instance works out for the signed-in account, as a
// hook of its own. The achievements page asked for them where it stood; the
// Dashboard's card for the next goal asks too, and asks again when usage was
// uploaded — usage moved, and a badge may have been earned since.

export function resolveCloudBadgeIdentity({ authLoading, authEnabled, authUserId, mockEnabled }) {
  if (mockEnabled) {
    return { authLoading: false, signedIn: true, userId: "mock-user" };
  }
  const signedIn = Boolean(authEnabled && authUserId);
  return {
    authLoading: Boolean(authLoading),
    signedIn,
    userId: signedIn ? authUserId : null,
  };
}

/**
 * Cloud badges for the signed-in user via their own profile payload.
 *
 *   refreshOn   the name of a window event after which they are asked for
 *               again; what was brought stays on show meanwhile
 *   enabled     false: nothing is asked, and the status is "disabled"
 */
export function useCloudBadges({ refreshOn = null, enabled = true } = {}) {
  const auth = useInsforgeAuth();
  const [state, setState] = useState({ status: "loading", achievements: [], userId: null });
  const mockEnabled = isMockEnabled();
  const { authLoading, signedIn, userId } = resolveCloudBadgeIdentity({
    authLoading: auth?.loading,
    authEnabled: auth?.enabled,
    authUserId: auth?.user?.id,
    mockEnabled,
  });

  useEffect(() => {
    if (!enabled) {
      setState({ status: "disabled", achievements: [], userId: null });
      return undefined;
    }
    if (authLoading) {
      setState({ status: "loading", achievements: [], userId: null });
      return undefined;
    }
    if (!signedIn) {
      setState({ status: "signed-out", achievements: [], userId: null });
      return undefined;
    }
    let cancelled = false;
    // Auth can hydrate after the local endpoint has already resolved. Reset
    // synchronously for this user and keep the merged wall behind its skeleton
    // until the cloud request settles, otherwise the three local badges flash
    // first and the whole wall recolors/reorders a moment later.
    setState({ status: "loading", achievements: [], userId });
    const ask = async (again) => {
      try {
        const accessToken = mockEnabled ? null : await auth.getAccessToken?.();
        const data = await getUserBadges({
          accessToken,
          userId,
        });
        if (cancelled) return;
        setState({
          status: "ready",
          achievements: Array.isArray(data?.badges) ? data.badges : [],
          // What the instance withholds while its board is too small for it (this fork, step 21), for the page to say so.
          withheld: readWithheld(data?.withheld),
          userId,
        });
      } catch {
        // An ask again that fails leaves what was brought last time on show.
        if (!cancelled && !again) setState({ status: "error", achievements: [], userId });
      }
    };
    ask(false);
    const onRefresh = () => ask(true);
    if (refreshOn) window.addEventListener(refreshOn, onRefresh);
    return () => {
      cancelled = true;
      if (refreshOn) window.removeEventListener(refreshOn, onRefresh);
    };
  }, [authLoading, mockEnabled, signedIn, userId, enabled, refreshOn]);

  return {
    ...state,
    signedIn,
    settled: cloudBadgesSettled({ authLoading, signedIn, userId, state }),
  };
}

export function cloudBadgesSettled({ authLoading, signedIn, userId, state }) {
  if (state.status === "disabled") return true;
  if (authLoading) return false;
  if (!signedIn) return state.status === "signed-out";
  return state.userId === userId && (state.status === "ready" || state.status === "error");
}
