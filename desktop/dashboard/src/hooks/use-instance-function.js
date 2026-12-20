import { useEffect, useState } from "react";
import { probeInstanceFunction } from "../lib/api";

/**
 * Whether the instance in use has a function. A page shows what a function
 * gives only where there is one: a badge to embed in a README is the official
 * cloud's, and this fork's instances' from 2.2.6; an instance deployed without
 * it would give a broken image. The badge functions answer an image, which
 * counts as an answer.
 *
 * `undefined` while the instance is being asked; then `false` where the
 * instance has no such function, `true` where it answered, and `null` where
 * it could not be asked at all — which callers read as "not known to be
 * missing", as nothing was before anything asked.
 *
 * @param {string} slug the function's name, as the dashboard calls it
 * @param {{ enabled?: boolean, params?: Record<string, unknown> }} [options]
 */
export function useInstanceFunction(slug, { enabled = true, params } = {}) {
  const [state, setState] = useState({ slug: null, has: undefined });

  useEffect(() => {
    if (!enabled || !slug) return undefined;
    let active = true;
    // The answer for the remote last asked is kept, so this is one request a page.
    probeInstanceFunction(slug, params)
      .then((has) => {
        if (active) setState({ slug, has });
      })
      .catch(() => {
        if (active) setState({ slug, has: null });
      });
    return () => {
      active = false;
    };
    // The params name the function's owner, which does not change while a page is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, enabled]);

  return state.slug === slug ? state.has : undefined;
}
