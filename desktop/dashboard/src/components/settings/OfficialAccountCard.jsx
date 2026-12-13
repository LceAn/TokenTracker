import React, { useCallback, useEffect, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Loader2, X } from "lucide-react";
import { copy } from "../../lib/copy";
import { resolveAuthAccessTokenWithRetry } from "../../lib/auth-token";
import { isLocalDashboardHost } from "../../lib/host-mode";
import { bindOfficialAccount, getOfficialLink, unbindOfficialAccount } from "../../lib/official-link";
import { signInToOfficial } from "../../lib/official-signin";
import { OfficialImportDialog } from "./OfficialImportDialog.jsx";
import { UsageFileImportDialog } from "./UsageFileImportDialog.jsx";
import { SETTINGS_INPUT_CLASS, SectionCard, SettingsRow } from "./Controls.jsx";
import { ConfirmModal } from "../../ui/components/ConfirmModal.jsx";
import { Button } from "../../ui/components/Button.jsx";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ERROR_COPY_KEYS = {
  invalid_official_email: "settings.instance.wizard.error.email",
  invalid_official_password: "settings.account.official.error.rejected",
  official_signin_rejected: "settings.account.official.error.rejected",
  official_rate_limited: "settings.account.official.error.rateLimited",
  official_unreachable: "settings.account.official.error.unreachable",
  official_unavailable: "settings.account.official.error.unreachable",
  official_token_rejected: "settings.account.official.error.tokenRejected",
  official_account_taken: "settings.account.official.error.tokenTaken",
  too_many_attempts: "settings.account.official.error.tooManyAttempts",
};

const SOON_BADGE_CLASS =
  "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium border-oai-gray-200 bg-oai-gray-50 text-oai-gray-700 dark:border-oai-gray-800 dark:bg-oai-gray-800/60 dark:text-oai-gray-300";
const CLOSE_CLASS =
  "inline-flex size-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md border-0 bg-transparent p-0 text-oai-gray-500 transition-colors hover:bg-oai-gray-100 hover:text-oai-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-oai-gray-500 dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-oai-white";
const LABEL_CLASS = "text-xs font-medium text-oai-gray-500 dark:text-oai-gray-400";

// What went wrong, in words. A 404 is how both a local server without the
// sign-in route and an instance without the link function answer.
function reasonText(error, fallback) {
  const code = error?.message;
  if (ERROR_COPY_KEYS[code]) return copy(ERROR_COPY_KEYS[code]);
  if (code === "HTTP 404") return copy("settings.account.official.unavailable");
  return copy(fallback);
}

function boundOn(linkedAt) {
  const date = new Date(linkedAt);
  return linkedAt && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(undefined, { dateStyle: "medium" }) : "";
}

/**
 * The official cloud account bound to the signed-in user's account on this
 * instance, shown only off the official cloud: there the account already is
 * the official one. Binding signs in to the official cloud once — through the
 * local server, so the password never reaches the page's instance — and hands
 * the short-lived token that comes back to the instance, which checks it with
 * the official cloud and keeps only the account's identity.
 *
 * `getAccessToken` is the session accessor of the auth context; `canBind` is
 * false where there is no local server to send the password through. Below
 * the binding are the two roads by which the usage of elsewhere is brought
 * here: from the official cloud, which needs that server, and from a file a
 * desktop app exported, which does not.
 */
export function OfficialAccountCard({ signedIn, getAccessToken, canBind = isLocalDashboardHost() }) {
  const [link, setLink] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const [unbindOpen, setUnbindOpen] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [fileOpen, setFileOpen] = useState(false);

  const accessToken = useCallback(async () => {
    const token = await resolveAuthAccessTokenWithRetry({ getAccessToken });
    if (!token) throw Object.assign(new Error("sign_in_required"), { status: 401 });
    return token;
  }, [getAccessToken]);

  useEffect(() => {
    if (!signedIn || typeof getAccessToken !== "function") return undefined;
    let active = true;
    setLoading(true);
    setLoadError(null);
    accessToken()
      .then((token) => getOfficialLink(token))
      .then((result) => { if (active) setLink(result); })
      .catch((error) => { if (active) setLoadError(error); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [signedIn, getAccessToken, accessToken]);

  // The account is signed in to first, and only its token travels on: the
  // instance cannot vouch for a password, and never sees one.
  const bind = async (event) => {
    event.preventDefault();
    if (busy) return;
    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setProblem(copy("settings.instance.wizard.error.email"));
      return;
    }
    if (!password) {
      setProblem(copy("settings.account.official.error.rejected"));
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      const session = await accessToken();
      const { token } = await signInToOfficial({ email: trimmedEmail, password });
      setPassword("");
      const result = await bindOfficialAccount(session, token);
      setLink(result);
      setDialogOpen(false);
    } catch (error) {
      setProblem(reasonText(error, "settings.account.official.error.generic"));
    } finally {
      setBusy(false);
    }
  };

  const unbind = async () => {
    setBusy(true);
    setActionError(null);
    try {
      const session = await accessToken();
      setLink(await unbindOfficialAccount(session));
      setUnbindOpen(false);
    } catch (error) {
      setActionError(reasonText(error, "settings.account.official.error.generic"));
    } finally {
      setBusy(false);
    }
  };

  const official = link?.official || null;
  const when = boundOn(official?.linked_at);
  const hint = official
    ? [when ? copy("settings.account.official.linkedAt", { date: when }) : "", official.display_name || ""].filter(Boolean).join(" · ")
    : copy("settings.account.official.intro");

  return (
    <SectionCard title={copy("settings.account.official.title")}>
      <SettingsRow
        label={official ? copy("settings.account.official.linked", { email: official.email }) : copy("settings.account.official.notLinked")}
        hint={hint}
        control={official ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={busy || loading}
            onClick={() => { setActionError(null); setUnbindOpen(true); }}
          >
            {copy("settings.account.official.action.unbind")}
          </Button>
        ) : (
          <Button
            size="sm"
            disabled={busy || loading || !canBind}
            onClick={() => { setProblem(null); setEmail(""); setPassword(""); setDialogOpen(true); }}
          >
            {copy("settings.account.official.action.bind")}
          </Button>
        )}
      />
      {loading ? (
        <p role="status" className="flex items-center gap-2 py-3 text-xs text-oai-gray-500 dark:text-oai-gray-400">
          <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden />
          {copy("settings.account.official.loading")}
        </p>
      ) : null}
      {!loading && loadError ? (
        <p role="alert" className="py-3 text-xs text-red-600 dark:text-red-400">{reasonText(loadError, "settings.account.official.error.load")}</p>
      ) : null}
      {!canBind ? (
        <p className="py-3 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">{copy("settings.account.official.needsApp")}</p>
      ) : null}
      {/* The usage the official cloud keeps, brought here. It signs in the
          same way, so it needs the local server as the binding does. */}
      <SettingsRow
        label={copy("settings.account.official.import.row.title")}
        hint={copy("settings.account.official.import.row.body")}
        control={
          <Button size="sm" disabled={busy || loading || !canBind} onClick={() => { setImportOpen(true); }}>
            {copy("settings.account.official.import.row.action")}
          </Button>
        }
      />
      {!canBind ? (
        <p className="py-3 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">{copy("settings.account.official.import.needs_app")}</p>
      ) : null}
      {/* The usage a file holds, brought here. The page reads the file itself
          and hands its rows to the instance, so it needs no local server and
          works on a hosted site too. */}
      <SettingsRow
        label={copy("settings.account.file_import.row.title")}
        hint={copy("settings.account.file_import.row.body", {
          export: copy("settings.local_data.export"),
          settings: copy("nav.settings"),
          data: copy("settings.local_data.title"),
        })}
        control={
          <Button size="sm" disabled={busy} onClick={() => setFileOpen(true)}>
            {copy("settings.account.file_import.row.action")}
          </Button>
        }
      />
      <SettingsRow
        label={copy("settings.account.official.sync.title")}
        hint={copy("settings.account.official.sync.body")}
        control={<span className={SOON_BADGE_CLASS}>{copy("settings.account.official.sync.soon")}</span>}
      />
      <ConfirmModal
        open={unbindOpen}
        title={copy("settings.account.official.unbind.title")}
        description={copy("settings.account.official.unbind.body")}
        confirmLabel={copy("settings.account.official.action.unbind")}
        cancelLabel={copy("shared.action.cancel")}
        error={actionError}
        busy={busy}
        onConfirm={unbind}
        onCancel={() => setUnbindOpen(false)}
      />
      <OfficialImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        getAccessToken={getAccessToken}
        onFromFile={() => { setImportOpen(false); setFileOpen(true); }}
      />
      <UsageFileImportDialog open={fileOpen} onOpenChange={setFileOpen} getAccessToken={getAccessToken} />
      <Dialog.Root open={dialogOpen} onOpenChange={(next) => { if (!next && !busy) setDialogOpen(false); }}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/40 transition-opacity duration-200 ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
          <Dialog.Viewport className="fixed inset-0 z-[101] flex items-center justify-center p-4">
            <Dialog.Popup aria-modal="true" className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-oai-gray-200 dark:bg-oai-gray-950 dark:ring-oai-gray-800">
              <div className="flex items-start justify-between gap-4">
                <Dialog.Title className="text-base font-semibold text-oai-black dark:text-white">
                  {copy("settings.account.official.dialog.title")}
                </Dialog.Title>
                <Dialog.Close disabled={busy} aria-label={copy("shared.dialog.close")} className={CLOSE_CLASS}>
                  <X size={18} aria-hidden />
                </Dialog.Close>
              </div>
              <Dialog.Description className="mt-2 text-sm leading-6 text-oai-gray-600 dark:text-oai-gray-300">
                {copy("settings.account.official.dialog.body")}
              </Dialog.Description>
              <form onSubmit={bind} className="mt-4 flex flex-col gap-3" noValidate>
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>{copy("login.field.email")}</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="username"
                    spellCheck={false}
                    maxLength={254}
                    disabled={busy}
                    className={SETTINGS_INPUT_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>{copy("login.field.password")}</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    maxLength={1024}
                    disabled={busy}
                    className={SETTINGS_INPUT_CLASS}
                  />
                </label>
                {problem ? (
                  <p role="alert" className="text-sm leading-6 text-red-600 dark:text-red-400">{problem}</p>
                ) : null}
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => setDialogOpen(false)}>
                    {copy("shared.action.cancel")}
                  </Button>
                  <Button type="submit" size="sm" className="gap-1.5" disabled={busy}>
                    {busy ? <WorkingLabel /> : copy("settings.account.official.action.bind")}
                  </Button>
                </div>
              </form>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>
    </SectionCard>
  );
}

function WorkingLabel() {
  return (
    <>
      <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden />
      {copy("settings.account.official.action.bind")}
    </>
  );
}
