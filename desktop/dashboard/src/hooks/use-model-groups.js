import { useCallback, useEffect, useMemo, useState } from "react";
import { useInsforgeAuth } from "../contexts/InsforgeAuthContext.jsx";
import { fetchCloudModelGroups, hasModelGroupsFunction, saveCloudModelGroups } from "../lib/api";
import { isMockEnabled } from "../lib/mock-mode";
import { isLocalDashboardHost } from "../lib/host-mode";
import { postWithAuthRefresh } from "../lib/local-api-post";

const DEMO_GROUPS_KEY = "tt.exampleModelGroups.v1";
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

// What the server answers: the groups and why a saved file was ignored if it
// was. Null for anything else: a server that does not know the route, or an
// account that is not signed in to the cloud.
function normalizeLoaded(data) {
  if (!data || typeof data !== "object" || data.ok !== true || !Array.isArray(data.groups)) return null;
  return {
    groups: data.groups.map(normalizeGroup).filter(Boolean),
    fileError: typeof data.error === "string" && data.error ? data.error : null,
    fileErrorIndex: Number.isInteger(data.errorIndex) ? data.errorIndex : null,
  };
}

// One save sent to a place. The local server answers HTTP 4xx/5xx with the
// reason in the body; the cloud function does the same for a refused list
// (status 400) and fetchInsforgeFunction throws those, with the reason kept on
// the error.
async function writeLocal(groups) {
  const res = await postWithAuthRefresh(MODEL_GROUPS_PATH, { groups });
  return { res, data: await res.json().catch(() => null) };
}

async function writeCloud(groups, token) {
  try {
    const data = await saveCloudModelGroups(groups, token);
    if (data && data.ok === true) return { res: { ok: true, status: 200 }, data };
    return { res: { ok: false, status: 400 }, data: data || null };
  } catch (error) {
    const status = Number(error?.status) || 0;
    if (status === 401 || status === 403) return { res: { ok: false, status }, data: { ok: false, error: "unauthorized" } };
    return {
      res: { ok: false, status },
      data: {
        ok: false,
        error: typeof error?.reason === "string" ? error.reason : "",
        model: typeof error?.model === "string" ? error.model : null,
      },
    };
  }
}

const reasonOf = (data) => ({
  code: data && typeof data.error === "string" ? data.error : "",
  model: data && typeof data.model === "string" ? data.model : null,
});

/**
 * The models the user merged into one row, kept with the account so the same
 * rows show on every device and on the hosted site:
 *
 *  - Signed in: the list is the account's, read and replaced through
 *    tokentracker-model-groups on the instance with the user's access token.
 *    This is the list applied to the dashboard's cloud (account) rows and the
 *    one the hosted settings page edits.
 *  - On a local dashboard host the list is also kept beside config.json, in
 *    model-groups.json, by the local server (same route name) — the local
 *    dashboard rows read it. Signed in, a save goes to both places; signed
 *    out, to the local one only. A list that only exists locally (kept by a
 *    build before the cloud list) is sent to the account by the next save.
 *  - A hosted page signed out has no list to show: `loading` is false and
 *    `loaded` is null.
 *
 * `loaded` is null as well on an instance whose build does not carry the
 * function yet, and where the local route is unknown.
 *
 * `where` says what the page is editing: "account" when the list is the
 * account's, "local" when it is this device's only, null when there is none.
 */
export function useModelGroups({ active = true, enabled = true, onSaved } = {}) {
  const auth = useInsforgeAuth();
  const signedIn = Boolean(auth?.signedIn);
  const authLoading = Boolean(auth?.loading);
  const [loaded, setLoaded] = useState(null);
  const [loading, setLoading] = useState(true);
  const [storage, setStorage] = useState(null); // "cloud" | "local" | "both" | "demo" | null
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const localHost = isLocalDashboardHost();
  const demo = isMockEnabled();
  const cloudReady = !demo && signedIn && !authLoading;
  const [cloudAvailable, setCloudAvailable] = useState(false);
  // Set when the cloud read succeeded: the list IS the account's, whether or not
  // the probe found the function.
  const [cloudKnown, setCloudKnown] = useState(false);
  const userId = auth?.user?.id || null;

  // Whether the instance in use carries tokentracker-model-groups: asked once
  // while signed in, with the user's token (the function refuses a request
  // without one before it could say it is there). Not asked when this is
  // already known.
  useEffect(() => {
    if (!active || !enabled || !cloudReady || cloudKnown) {
      if (!cloudReady) {
        setCloudAvailable(false);
        setCloudKnown(false);
      }
      return undefined;
    }
    let cancelled = false;
    (async () => {
      const token = await auth.getAccessToken().catch(() => null);
      if (cancelled || !token) return;
      const has = await hasModelGroupsFunction(token).catch(() => null);
      if (!cancelled) setCloudAvailable(has === true);
    })();
    return () => {
      cancelled = true;
    };
  }, [active, enabled, cloudReady, cloudKnown, auth, userId]);

  useEffect(() => {
    if (!active || !enabled) {
      setLoading(false);
      return undefined;
    }
    // Keep demo edits isolated from real local and account settings.
    if (demo) {
      let data;
      try { data = JSON.parse(localStorage.getItem(DEMO_GROUPS_KEY)); } catch { /* fresh demo */ }
      setLoaded(normalizeLoaded(data) || { groups: [] });
      setStorage("demo");
      setLoading(false);
      return undefined;
    }
    if (authLoading) {
      setLoading(true);
      return undefined;
    }
    if (!localHost && !signedIn) {
      // A hosted page with nobody signed in has no list to show.
      setLoaded(null);
      setStorage(null);
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      let local = null;
      if (localHost) {
        local = await fetch(MODEL_GROUPS_PATH, {
          method: "GET",
          headers: { Accept: "application/json" },
          cache: "no-store",
        })
          .then(async (res) => (res.ok ? normalizeLoaded(await res.json().catch(() => null)) : null))
          .catch(() => null);
      }
      let cloud = null;
      if (signedIn) {
        const token = await auth.getAccessToken().catch(() => null);
        if (token) {
          const has = await hasModelGroupsFunction(token).catch(() => null);
          if (!cancelled) setCloudAvailable(has === true);
          if (has === true) {
            cloud = await fetchCloudModelGroups(token)
              .then((data) => normalizeLoaded(data))
              .catch(() => null);
          }
        }
      }
      if (cancelled) return;
      if (cloud && local) {
        setLoaded(cloud);
        setStorage("both");
        setCloudKnown(true);
      } else if (cloud) {
        setLoaded(cloud);
        setStorage("cloud");
        setCloudKnown(true);
      } else if (local) {
        setLoaded(local);
        setStorage("local");
      } else {
        setLoaded(null);
        setStorage(null);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [active, enabled, localHost, signedIn, authLoading, auth, userId, demo]);

  const replace = useCallback(async (groups) => {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      if (storage === "demo") {
        const next = { ok: true, groups };
        localStorage.setItem(DEMO_GROUPS_KEY, JSON.stringify(next));
        setLoaded(normalizeLoaded(next));
        setSaved(true);
        onSaved?.(groups);
        return true;
      }
      const toCloud = storage === "cloud" || storage === "both";
      const toLocal = storage === "both" || storage === "local";
      if (!toCloud && !toLocal) {
        setError({ code: "", model: null });
        return false;
      }
      let token = null;
      if (toCloud) {
        token = await auth.getAccessToken().catch(() => null);
        if (!token) {
          setError({ code: "unauthorized", model: null });
          return false;
        }
      }
      // The account's copy is written first: it is the one every device reads.
      // Both places are asked, and if either refuses the save is reported as
      // not done — the list stays as it was. Where one of them took it, the
      // page is reloaded from the account so it shows what is really stored.
      let primary = null;
      if (toCloud) {
        primary = await writeCloud(groups, token);
        if (!primary.res.ok || !primary.data || primary.data.ok !== true) {
          setError(reasonOf(primary.data));
          return false;
        }
      }
      let local = null;
      if (toLocal) {
        local = await writeLocal(groups);
        if (!primary) primary = local;
      }
      const localOk = local ? (local.res.ok && local.data && local.data.ok === true) : true;
      if (!localOk) {
        // Where the account did not take it either, say why it refused (the
        // local server's own answer); where the account has the list now, show
        // what the account holds, so what is applied here is what every device
        // shows.
        if (toCloud) {
          setError({ code: "", model: null });
          if (token) {
            const fresh = await fetchCloudModelGroups(token).then((data) => normalizeLoaded(data)).catch(() => null);
            if (fresh) setLoaded(fresh);
          }
        } else {
          setError(reasonOf(local.data));
        }
        return false;
      }
      const next = normalizeLoaded(primary.data);
      if (next) setLoaded(next);
      setSaved(true);
      onSaved?.(groups);
      return true;
    } catch {
      setError({ code: "", model: null });
      return false;
    } finally {
      setBusy(false);
    }
  }, [storage, auth, onSaved]);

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

  const where = useMemo(() => {
    if (storage === "cloud" || storage === "both") return "account";
    if (storage === "local" || storage === "demo") return "local";
    return null;
  }, [storage]);

  return {
    loading,
    loaded,
    busy,
    error,
    saved,
    where,
    // The list is the account's (kept on the instance and shared by every
    // device): signed in, with the cloud list reachable from here.
    signedIn: cloudReady && (cloudAvailable || cloudKnown),
    replace,
    add,
    remove,
    removeMember,
  };
}
