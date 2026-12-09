import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * The sub-page a Settings section shows, kept in the address as `view=` so
 * that a sub-page can be linked to and survives a reload. A view that belongs
 * to another section, or one this section does not know, reads as the
 * section's default; the default itself is left out of the address.
 *
 * `views` belongs at the module level of its section, so that the callback
 * keeps its identity from one render to the next.
 *
 * @param {string[]} views - the views this section has, its default first
 *   unless `defaultView` says otherwise.
 * @param {object} [options]
 * @param {string} [options.defaultView=views[0]]
 * @param {boolean} [options.named=false] - write the default into the address
 *   too. For pages that live under another one: with no view in the address
 *   the parent shows its own page, so the default here has to be named.
 * @returns {{ view: string, selectView: (next: string) => void }}
 */
export function useSectionView(views, { defaultView = views[0], named = false } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get("view");
  const view = views.includes(requested) ? requested : defaultView;
  const selectView = useCallback(
    (next) => {
      setSearchParams(
        (current) => {
          const params = new URLSearchParams(current);
          if (!views.includes(next) || (!named && next === defaultView)) {
            params.delete("view");
          } else {
            params.set("view", next);
          }
          return params;
        },
        { replace: true },
      );
    },
    [defaultView, named, setSearchParams, views],
  );
  return { view, selectView };
}
