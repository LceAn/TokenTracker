import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInsforgeAuth } from "../../contexts/InsforgeAuthContext.jsx";
import { resolveAuthAccessTokenWithRetry } from "../../lib/auth-token";
import { getPublicVisibility, setPublicVisibility } from "../../lib/api";
import { runCloudUsageSyncNow } from "../../lib/cloud-sync";
import {
  CLOUD_USAGE_SYNCED_EVENT,
  getCloudSyncEnabled,
  isLocalDashboardHost,
  setCloudSyncEnabled,
} from "../../lib/cloud-sync-prefs";
import { copy } from "../../lib/copy";
import { normalizeGithubProfileUrl, pickDisplayName, pickEmail } from "./AccountSectionUtils.js";
import { clearCloudPromptFailure, recordCloudPromptFailure } from "../../lib/cloud-prompt-policy.js";
import { getInsforgeRemoteUrl } from "../../lib/insforge-config";

function warnSettingsAction(label, error) {
  console.warn(`[tokentracker] settings ${label}:`, error);
}

// What each server answered when asked whether it keeps public profiles, by
// its address, so that a server is asked once for as long as the page lives.
const publicProfileSupport = new Map();

/**
 * Asks the server, without signing in, whether it keeps public profiles. The
 * call that saves one refuses a guest, so a server that has it answers by
 * asking for a sign-in; a server that has no such call answers 404. A server
 * that could not be reached at all settles as `null`: the question stays
 * open, and it is asked again next time.
 *
 * @returns {Promise<boolean | null>}
 */
export function probePublicProfileSupport(remoteUrl = getInsforgeRemoteUrl()) {
  const asked = publicProfileSupport.get(remoteUrl);
  if (asked) return asked;
  // Any answer but "not found" means the call is there; only a request that
  // got no answer leaves the question open.
  const answer = getPublicVisibility().then(
    () => true,
    (error) => (typeof error?.status === "number" ? error.status !== 404 : null),
  );
  publicProfileSupport.set(remoteUrl, answer);
  answer.then((supported) => {
    if (supported === null) publicProfileSupport.delete(remoteUrl);
  });
  return answer;
}

// `undefined` while the server is being asked. A server that could not be
// asked counts as having public profiles, as every server did before this
// was asked at all: the profile is then loaded, and a failure shows as one.
function usePublicProfileSupport(signedIn) {
  const remoteUrl = getInsforgeRemoteUrl();
  const [answer, setAnswer] = useState({ remoteUrl: null, supported: undefined });
  useEffect(() => {
    if (!signedIn) return undefined;
    let active = true;
    probePublicProfileSupport(remoteUrl).then((supported) => {
      if (active) setAnswer({ remoteUrl, supported });
    });
    return () => {
      active = false;
    };
  }, [remoteUrl, signedIn]);
  if (answer.remoteUrl !== remoteUrl) return undefined;
  return answer.supported === null ? true : answer.supported;
}

function useCloudSyncControl(getAccessToken, enabled, signedIn, userId) {
  const [cloudSyncOn, setCloudSyncOn] = useState(() => getCloudSyncEnabled());
  const showLocalCloudSync = enabled && signedIn && isLocalDashboardHost();
  const scope = useMemo(() => ({ active: true, busy: false }), [getAccessToken, enabled, signedIn, userId]);
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const [syncState, setSyncState] = useState(null);
  const currentSyncState = syncState?.scope === scope ? syncState : null;
  // Whether the sync running now ended in an upload, which only the event
  // says: the call itself returns nothing for an upload, an empty run and a
  // cooldown alike.
  const syncUploaded = useRef(false);

  useEffect(() => {
    scope.active = true;
    const preferenceChanged = () => {
      const next = getCloudSyncEnabled();
      setCloudSyncOn(next);
      if (!next) setSyncState((current) => current?.scope === scope ? { ...current, error: null } : current);
    };
    const uploaded = () => {
      if (scope.busy) syncUploaded.current = true;
      setSyncState((current) => current?.scope === scope ? { ...current, error: null } : current);
      clearCloudPromptFailure(userId, "cloud-sync");
    };
    preferenceChanged();
    window.addEventListener("tt.cloudSyncChanged", preferenceChanged);
    window.addEventListener("storage", preferenceChanged);
    window.addEventListener(CLOUD_USAGE_SYNCED_EVENT, uploaded);
    return () => {
      scope.active = false;
      window.removeEventListener("tt.cloudSyncChanged", preferenceChanged);
      window.removeEventListener("storage", preferenceChanged);
      window.removeEventListener(CLOUD_USAGE_SYNCED_EVENT, uploaded);
    };
  }, [scope, userId]);

  const handleCloudSyncRetry = useCallback(async () => {
    if (!showLocalCloudSync || !getCloudSyncEnabled() || scope.busy || !scope.active || currentScope.current !== scope) return;
    scope.busy = true;
    syncUploaded.current = false;
    setSyncState({ scope, pending: true, error: null });
    const isCurrent = () => scope.active && currentScope.current === scope && getCloudSyncEnabled();
    try {
      await runCloudUsageSyncNow(() => getAccessToken());
      // This API returns void for uploads, no-op and cooldown alike. The saved
      // opt-in remains enabled; only CLOUD_USAGE_SYNCED_EVENT proves an upload.
    } catch (error) {
      if (!isCurrent()) return;
      const accessFailure = ["cloud_membership_required", "cloud_read_only_expired", "cloud_history_window_exceeded",
        "cloud_machine_limit", "machine_limit_exceeded", "cloud_machine_paused"].includes(error?.code);
      if (accessFailure) recordCloudPromptFailure(userId, error.code, error.membership, "cloud-sync");
      else setSyncState({ scope, pending: true, error: { code: "billing_network_error" } });
      warnSettingsAction("cloud sync", error);
    } finally {
      scope.busy = false;
      if (scope.active && currentScope.current === scope) {
        const uploaded = syncUploaded.current;
        setSyncState((current) => current?.scope === scope ? { ...current, pending: false, uploaded } : current);
        // Said once, after the sync asked for: it goes again before it reads
        // as the state of a later moment.
        if (uploaded) globalThis.setTimeout(() => {
          if (scope.active && currentScope.current === scope)
            setSyncState((current) => current?.scope === scope ? { ...current, uploaded: false } : current);
        }, 6000);
      }
    }
  }, [showLocalCloudSync, scope, getAccessToken, userId]);

  const handleCloudSyncToggle = useCallback(async () => {
    if (!showLocalCloudSync || scope.busy || !scope.active || currentScope.current !== scope) return;
    const next = !getCloudSyncEnabled();
    setSyncState({ scope, pending: false, error: null });
    setCloudSyncEnabled(next);
    setCloudSyncOn(next);
    if (next) await handleCloudSyncRetry();
    else clearCloudPromptFailure(userId, "cloud-sync");
  }, [showLocalCloudSync, scope, handleCloudSyncRetry, userId]);

  const handleCloudSyncDisable = useCallback(() => {
    if (!showLocalCloudSync || !scope.active || currentScope.current !== scope) return;
    // "Use local data" remains an immediate opt-out even while a manual
    // attempt is pending. The sync runner observes the changed preference.
    setCloudSyncEnabled(false);
    setCloudSyncOn(false);
    setSyncState((current) => current?.scope === scope ? { ...current, error: null } : current);
    clearCloudPromptFailure(userId, "cloud-sync");
  }, [showLocalCloudSync, scope, userId]);

  return { cloudSyncOn, cloudSyncPending: Boolean(currentSyncState?.pending), cloudSyncError: currentSyncState?.error,
    cloudSyncUploaded: currentSyncState?.uploaded === true,
    handleCloudSyncToggle, handleCloudSyncRetry, handleCloudSyncDisable, showLocalCloudSync };
}

/**
 * The picture the reader picked, kept in `users.profile.avatar_url` — the field
 * the header already draws. `setProfile` writes it on the server and updates
 * the cached user, so the new picture shows without a reload.
 */
function useAvatarActions(auth) {
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState(null);
  const url = typeof auth.user?.profile?.avatar_url === "string" ? auth.user.profile.avatar_url : "";

  const write = useCallback(async (value) => {
    if (!auth.client || !auth.signedIn) return false;
    setSaving(true);
    setProblem(null);
    try {
      const current = auth.user?.profile && typeof auth.user.profile === "object" ? auth.user.profile : {};
      const { error } = await auth.client.auth.setProfile({ ...current, avatar_url: value });
      if (error) throw error;
      await auth.refreshUser?.();
      return true;
    } catch {
      setProblem("save");
      return false;
    } finally {
      setSaving(false);
    }
  }, [auth.client, auth.signedIn, auth.user, auth.refreshUser]);

  const choose = useCallback(async (file) => {
    const { fileToAvatarDataUrl, avatarFileProblem } = await import("../../lib/avatar-image.js");
    const refusal = avatarFileProblem(file);
    if (refusal) {
      setProblem(refusal);
      return false;
    }
    try {
      const dataUrl = await fileToAvatarDataUrl(file);
      return await write(dataUrl);
    } catch (error) {
      setProblem(error?.code === "decode" || error?.code === "canvas" ? error.code : "save");
      return false;
    }
  }, [write]);

  const remove = useCallback(() => write(null), [write]);

  return { url, saving, problem, choose, remove };
}

function useProfileState(user) {
  const [publicProfileOn, setPublicProfileOn] = useState(false);
  const [anonymousOn, setAnonymousOn] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [customDisplayName, setCustomDisplayName] = useState(null);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [showGithubOn, setShowGithubOn] = useState(false);
  const [githubUrl, setGithubUrl] = useState("");
  const [githubInput, setGithubInput] = useState("");
  const [editingGithub, setEditingGithub] = useState(false);
  const [githubError, setGithubError] = useState(null);
  const displayName = useMemo(() => pickDisplayName(user), [user]);
  const email = useMemo(() => pickEmail(user), [user]);
  const userId = useMemo(() => (typeof user?.id === "string" ? user.id.trim() : ""), [user]);
  const loadSetters = useMemo(() => ({
    setAnonymousOn,
    setCustomDisplayName,
    setGithubUrl,
    setProfileLoading,
    setPublicProfileOn,
    setShowGithubOn,
  }), []);

  return {
    anonymousOn,
    customDisplayName,
    displayName,
    editingGithub,
    editingName,
    email,
    githubError,
    githubInput,
    githubUrl,
    loadSetters,
    nameInput,
    profileLoading,
    profileSaving,
    publicProfileOn,
    setAnonymousOn,
    setCustomDisplayName,
    setEditingGithub,
    setEditingName,
    setGithubError,
    setGithubInput,
    setGithubUrl,
    setNameInput,
    setProfileLoading,
    setProfileSaving,
    setPublicProfileOn,
    setShowGithubOn,
    showGithubOn,
    userId,
  };
}

function useProfileLoad(getAccessToken, signedIn, state) {
  useEffect(() => {
    if (!signedIn) return undefined;
    let active = true;
    state.setProfileLoading(true);
    (async () => {
      try {
        const token = await resolveAuthAccessTokenWithRetry({ getAccessToken });
        if (!active || !token) return;
        const data = await getPublicVisibility({ accessToken: token });
        if (!active) return;
        state.setPublicProfileOn(Boolean(data?.enabled));
        state.setAnonymousOn(Boolean(data?.anonymous));
        if (data?.display_name) state.setCustomDisplayName(data.display_name);
        state.setShowGithubOn(Boolean(data?.show_github_url));
        state.setGithubUrl(data?.github_url || "");
      } catch (error) {
        warnSettingsAction("load public profile", error);
      } finally {
        if (active) state.setProfileLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [getAccessToken, signedIn, state]);
}

function useProfileMutation(getAccessToken, state, available) {
  return useCallback(async (payload, { label, onError, onSuccess } = {}) => {
    if (!available || state.profileSaving) return false;
    state.setProfileSaving(true);
    try {
      const token = await resolveAuthAccessTokenWithRetry({ getAccessToken });
      if (!token) return false;
      const response = await setPublicVisibility({ accessToken: token, ...payload });
      onSuccess?.(response);
      return true;
    } catch (error) {
      if (onError) onError(error);
      else warnSettingsAction(label || "mutate profile", error);
      return false;
    } finally {
      state.setProfileSaving(false);
    }
  }, [getAccessToken, state, available]);
}

function buildNameProps(state, actions) {
  return {
    anonymousOn: state.anonymousOn,
    customDisplayName: state.customDisplayName,
    displayName: state.displayName,
    editingName: state.editingName,
    handleAnonymousToggle: actions.handleAnonymousToggle,
    handleSaveName: actions.handleSaveName,
    nameInput: state.nameInput,
    profileLoading: state.profileLoading,
    profileSaving: state.profileSaving,
    setEditingName: state.setEditingName,
    setNameInput: state.setNameInput,
    startEditingName: actions.startEditingName,
  };
}

function buildGithubProps(state, actions) {
  return {
    editingGithub: state.editingGithub,
    githubError: state.githubError,
    githubInput: state.githubInput,
    githubUrl: state.githubUrl,
    handleSaveGithub: actions.handleSaveGithub,
    handleShowGithubToggle: actions.handleShowGithubToggle,
    profileLoading: state.profileLoading,
    profileSaving: state.profileSaving,
    setEditingGithub: state.setEditingGithub,
    setGithubError: state.setGithubError,
    setGithubInput: state.setGithubInput,
    showGithubOn: state.showGithubOn,
    startEditingGithub: actions.startEditingGithub,
  };
}

function useVisibilityActions(state, mutateProfile) {
  const handlePublicProfileToggle = useCallback(async () => {
    const next = !state.publicProfileOn;
    await mutateProfile(
      { enabled: next },
      { label: "toggle public profile", onSuccess: () => state.setPublicProfileOn(next) },
    );
  }, [mutateProfile, state]);

  const handleAnonymousToggle = useCallback(async () => {
    const next = !state.anonymousOn;
    await mutateProfile(
      { anonymous: next },
      { label: "toggle anonymous", onSuccess: () => state.setAnonymousOn(next) },
    );
  }, [mutateProfile, state]);

  return { handleAnonymousToggle, handlePublicProfileToggle };
}

function useNameActions(state, mutateProfile, refreshDisplayName) {
  const handleSaveName = useCallback(async () => {
    const trimmed = state.nameInput.trim().slice(0, 50);
    if (!trimmed) return;
    await mutateProfile({ display_name: trimmed }, {
      label: "save display name",
      onSuccess: () => {
        state.setCustomDisplayName(trimmed);
        state.setEditingName(false);
        // Propagate to the shared auth-context displayName so the sidebar
        // avatar/name updates immediately, without a full page reload. The
        // leaderboard self-name comes from a server snapshot and updates on
        // its own refresh cadence.
        refreshDisplayName?.();
      },
    });
  }, [mutateProfile, state, refreshDisplayName]);

  const startEditingName = useCallback(() => {
    state.setNameInput(state.customDisplayName || state.displayName);
    state.setEditingName(true);
  }, [state]);

  return { handleSaveName, startEditingName };
}

function useGithubActions(state, mutateProfile) {
  const handleShowGithubToggle = useCallback(async () => {
    if (!state.showGithubOn && !state.githubUrl) {
      state.setEditingGithub(true);
      state.setGithubInput("");
      state.setGithubError(null);
      return;
    }
    const next = !state.showGithubOn;
    await mutateProfile(
      { show_github_url: next },
      { label: "toggle GitHub profile", onSuccess: () => state.setShowGithubOn(next) },
    );
  }, [mutateProfile, state]);

  const handleSaveGithub = useCallback(async () => {
    const normalizedUrl = normalizeGithubProfileUrl(state.githubInput);
    if (state.githubInput.trim() && !normalizedUrl) {
      state.setGithubError(copy("settings.account.githubUrlInvalid"));
      return;
    }
    state.setGithubError(null);
    await mutateProfile(
      { github_url: normalizedUrl, show_github_url: Boolean(normalizedUrl) },
      {
        label: "save GitHub profile",
        onError: (error) => state.setGithubError(error?.message || copy("settings.account.githubUrlInvalid")),
        onSuccess: (response) => {
          state.setGithubUrl(response?.github_url || normalizedUrl || "");
          state.setShowGithubOn(Boolean(normalizedUrl));
          state.setEditingGithub(false);
        },
      },
    );
  }, [mutateProfile, state]);

  const startEditingGithub = useCallback(() => {
    state.setGithubInput(state.githubUrl);
    state.setGithubError(null);
    state.setEditingGithub(true);
  }, [state]);

  return { handleSaveGithub, handleShowGithubToggle, startEditingGithub };
}

export function useAccountProfileSettings() {
  const auth = useInsforgeAuth();
  // Asked of the server, not read from the kind of instance it is taken for:
  // an instance this fork runs keeps a leaderboard of its own.
  const support = usePublicProfileSupport(auth.signedIn);
  const publicProfileAvailable = support === null ? true : support;
  const profileSupported = publicProfileAvailable === true;
  const state = useProfileState(auth.user);
  const cloudSync = useCloudSyncControl(auth.getAccessToken, auth.enabled, auth.signedIn, auth.user?.id);
  useProfileLoad(auth.getAccessToken, auth.signedIn && profileSupported, state.loadSetters);
  const mutateProfile = useProfileMutation(auth.getAccessToken, state, profileSupported);
  const visibilityActions = useVisibilityActions(state, mutateProfile);
  const nameActions = useNameActions(state, mutateProfile, auth.refreshDisplayName);
  const githubActions = useGithubActions(state, mutateProfile);
  const avatar = useAvatarActions(auth);

  return {
    ...auth,
    avatar,
    ...cloudSync,
    email: state.email,
    handlePublicProfileToggle: visibilityActions.handlePublicProfileToggle,
    userId: state.userId,
    name: buildNameProps(state, { ...visibilityActions, ...nameActions }),
    github: buildGithubProps(state, githubActions),
    profileLoading: state.profileLoading || (auth.signedIn && publicProfileAvailable === undefined),
    profileSaving: state.profileSaving,
    publicProfileOn: profileSupported && state.publicProfileOn,
    publicProfileAvailable,
  };
}
