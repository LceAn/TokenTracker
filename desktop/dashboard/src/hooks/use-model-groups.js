import { useCallback, useEffect, useState } from "react";
import { isLocalDashboardHost } from "../lib/host-mode";
import { postWithAuthRefresh } from "../lib/local-api-post";

const MODEL_GROUPS_PATH = "/functions/tokentracker-model-groups";

// One group as the page reads it: the canonical name shown for the model, and
// the other spellings of the same model that fold into it.
function normalizeGroup(group) {
  if (!group || typeof group !== "object" || typeof group.name !== "string") return null;
  const name = group.name.trim();
  if (!name) return null;
  const members = Array.isArray(group.members)
    ? group.members.filter((member) => typeof member === "string" && member.trim()).map((member) => member.trim())
    : [];
  return { name, members };
}

// What the server answers: the groups and why the file was ignored if it was.
// Null for anything else: a public deploy has no local server, and an older
// one does not know the route.
function normalizeLoaded(data) {
  if (!data || typeof data !== "object" || data.ok !== true || !Array.isArray(data.groups)) return null;
  return {
    groups: data.groups.map(normalizeGroup).filter(Boolean),
    fileError: typeof data.error === "string" && data.error ? data.error : null,
    fileErrorIndex: Number.isInteger(data.errorIndex) ? data.errorIndex : null,
  };
}

/**
 * The models the user merged into one row, kept by the local server in a file
 * beside config.json (model-groups.json).
 *
 * Only runs on a local dashboard host — a public deploy has no local server to
 * talk to, so nothing is asked for and `loaded` stays null. `replace` sends
 * the whole list, which replaces the saved one; a save that is refused comes
 * back as `error`, holding the server's code.
 */
export function useModelGroups({ active = true } = {}) {
  const [loaded, setLoaded] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!active) return undefined;
    if (!isLocalDashboardHost()) {
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    fetch(MODEL_GROUPS_PATH, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    })
      .then(async (res) => (res.ok ? normalizeLoaded(await res.json().catch(() => null)) : null))
      .then((next) => {
        if (cancelled) return;
        setLoaded(next);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [active]);

  const replace = useCallback(async (groups) => {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const res = await postWithAuthRefresh(MODEL_GROUPS_PATH, { groups });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || data.ok !== true) {
        setError({ code: data && typeof data.error === "string" ? data.error : "", model: data && typeof data.model === "string" ? data.model : null });
        return false;
      }
      const next = normalizeLoaded(data);
      if (next) setLoaded(next);
      setSaved(true);
      return true;
    } catch {
      setError({ code: "", model: null });
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const add = useCallback(async (group) => replace([...(loaded?.groups || []), group]), [replace, loaded]);
  const remove = useCallback(
    async (group) => replace((loaded?.groups || []).filter((savedGroup) => savedGroup.name.toLowerCase() !== group.name.toLowerCase())),
    [replace, loaded],
  );
  // Remove a spelling from a group; a group left with no spelling goes away.
  const removeMember = useCallback(
    async (group, member) => {
      const memberKey = member.toLowerCase();
      const next = (loaded?.groups || [])
        .map((savedGroup) => savedGroup.name.toLowerCase() === group.name.toLowerCase()
          ? { ...savedGroup, members: savedGroup.members.filter((m) => m.toLowerCase() !== memberKey) }
          : savedGroup)
        .filter((savedGroup) => savedGroup.members.length > 0);
      return replace(next);
    },
    [replace, loaded],
  );

  return { loading, loaded, busy, error, saved, add, remove, removeMember };
}
