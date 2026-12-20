import { useEffect, useState } from "react";
import { getPublicVisibility, setPublicVisibility } from "../lib/api";
import { readBadgeProfile, wornPatch } from "../lib/badge-profile";
import { isMockEnabled } from "../lib/mock-data";

// This fork: the badges the signed-in account wears on an instance — one as a
// title, and up to SHOWCASE_MAX shown first on its profile — as the switch
// keeps them (self-host step 21; the shape of it is in lib/badge-profile).
//
// It is read from the switch, which is the signed-in user's own and already
// says how the board shows them. An instance answers with the two; the
// official cloud, an instance that has not run the step, and a request that
// failed answer without them, and there is nothing to wear there. So a page
// offers the two only once the answer has said the instance keeps them.

/**
 * The badges the signed-in account wears on an instance, and the two ways to
 * change them.
 *
 *   status     "idle" nothing is asked — not signed in, or not enabled;
 *              "loading", "ready", "unsupported" (the answer did not say the
 *              instance keeps them) or "error" (no answer)
 *   supported  the instance keeps them and said what is worn
 *   saving     a change is on its way
 *
 *   wearTitle(badgeId)      wear that badge as the title; null takes it off
 *   showFirst(badgeId, on)  put a badge in the showcase, or take it out
 *
 * Both change what is shown at once and save it; a save that fails puts back
 * what was worn and says so, for the caller to tell.
 *
 * @param {object} [options]
 * @param {boolean} [options.signedIn] the account is signed in to an instance
 * @param {string | null} [options.userId] its id there
 * @param {() => Promise<string>} [options.getAccessToken] its way to a token
 * @param {boolean} [options.enabled] false: nothing is asked
 */
export function useBadgeProfile({ signedIn, userId, getAccessToken, enabled = true } = {}) {
  const mockEnabled = isMockEnabled();
  const [state, setState] = useState({ status: "idle", titleId: null, showcase: [], saving: false });

  useEffect(() => {
    if (!enabled || mockEnabled || !signedIn || !userId) {
      setState({ status: "idle", titleId: null, showcase: [], saving: false });
      return undefined;
    }
    let cancelled = false;
    setState({ status: "loading", titleId: null, showcase: [], saving: false });
    const ask = async () => {
      try {
        const accessToken = await getAccessToken?.();
        const worn = readBadgeProfile(await getPublicVisibility({ accessToken }));
        if (cancelled) return;
        setState({ status: worn ? "ready" : "unsupported", titleId: worn?.titleId ?? null, showcase: worn?.showcase ?? [], saving: false });
      } catch {
        if (!cancelled) setState({ status: "error", titleId: null, showcase: [], saving: false });
      }
    };
    ask();
    return () => {
      cancelled = true;
    };
    // getAccessToken is the signed-in session's own way to a token and does
    // not change while a page is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, mockEnabled, signedIn, userId]);

  const save = async (next) => {
    const before = { titleId: state.titleId, showcase: state.showcase };
    setState({ ...state, ...next, saving: true });
    try {
      const accessToken = await getAccessToken?.();
      const saved = readBadgeProfile(await setPublicVisibility({ accessToken, ...wornPatch(next) }));
      // What the instance kept is what is worn; an answer that says nothing
      // of it leaves the change as asked for.
      setState((current) => ({ ...current, ...(saved || next), status: "ready", saving: false }));
      return { ok: true };
    } catch (error) {
      // Put back what was worn. `status` is the HTTP status of the refusal.
      setState({ ...state, ...before, saving: false });
      return { ok: false, status: typeof error?.status === "number" ? error.status : null };
    }
  };

  return {
    ...state,
    supported: state.status === "ready",
    wearTitle: (badgeId) => save({ titleId: badgeId, showcase: state.showcase }),
    showFirst: (badgeId, on) => save({
      titleId: state.titleId,
      showcase: on ? [...state.showcase, badgeId] : state.showcase.filter((id) => id !== badgeId),
    }),
  };
}
