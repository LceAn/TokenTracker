import React, { useCallback, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Loader2, X } from "lucide-react";
import { copy, getCopyLocale } from "../../lib/copy";
import { resolveAuthAccessTokenWithRetry } from "../../lib/auth-token";
import { useTokenFormat } from "../../hooks/useTokenFormat";
import { getBrowserTimeZone } from "../../lib/timezone";
import { signInToOfficial } from "../../lib/official-signin";
import {
  IMPORT_PLATFORM, importOfficialDevice, listInstanceDevices, listOfficialDevices,
} from "../../lib/official-import";
import { SETTINGS_INPUT_CLASS } from "./Controls.jsx";
import { Button } from "../../ui/components/Button.jsx";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const KEYS = "settings.account.official.import";
// The frame of this window, as the import from a file wears it too.
export const OFFICIAL_IMPORT_CLOSE_CLASS =
  "inline-flex size-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md border-0 bg-transparent p-0 text-oai-gray-500 transition-colors hover:bg-oai-gray-100 hover:text-oai-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-oai-gray-500 dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-oai-white";
const CLOSE_CLASS = OFFICIAL_IMPORT_CLOSE_CLASS;
const LABEL_CLASS = "text-xs font-medium text-oai-gray-500 dark:text-oai-gray-400";
const BADGE_CLASS =
  "mr-1.5 inline-flex items-center rounded-full border border-oai-gray-200 bg-oai-gray-50 px-1.5 py-0.5 text-[11px] text-oai-gray-600 dark:border-oai-gray-800 dark:bg-oai-gray-800/60 dark:text-oai-gray-300";

// What went wrong, in words. The sign-in reasons are the binding's; the rest
// are this import's own.
const REASONS = {
  invalid_official_email: "settings.instance.wizard.error.email",
  invalid_official_password: "settings.account.official.error.rejected",
  official_signin_rejected: "settings.account.official.error.rejected",
  official_rate_limited: "settings.account.official.error.rateLimited",
  official_unreachable: "settings.account.official.error.unreachable",
  official_unavailable: "settings.account.official.error.unreachable",
  "HTTP 404": "settings.account.official.unavailable",
  import_rejected: `${KEYS}.error.rejected`,
  import_membership: `${KEYS}.error.membership`,
  import_window: `${KEYS}.error.window`,
  import_rate_limited: `${KEYS}.error.rateLimited`,
  import_unreachable: `${KEYS}.error.unreachable`,
  import_invalid_data: `${KEYS}.error.data`,
  import_too_large: `${KEYS}.error.data`,
  import_instance_unreachable: `${KEYS}.error.instanceUnreachable`,
  import_instance_rejected: `${KEYS}.error.instance`,
  import_instance_failed: `${KEYS}.error.instance`,
  import_instance_changed: `${KEYS}.error.instanceChanged`,
  import_cancelled: `${KEYS}.error.cancelled`,
};

function reasonText(error) {
  const code = error?.message;
  if (REASONS[code]) return copy(REASONS[code]);
  return copy(`${KEYS}.error.generic`);
}

// Where the official cloud cannot help with the history, the road that does
// not go through it is pointed out under the words for the trouble: the
// official cloud opens no history to the account, or this app cannot reach
// it from this computer — at the sign-in, or at the reading that follows.
// Each names the text that says so.
const OTHER_ROADS = {
  import_membership: `${KEYS}.error.membership_file`,
  official_unreachable: `${KEYS}.error.unreachable_file`,
  official_unavailable: `${KEYS}.error.unreachable_file`,
  import_unreachable: `${KEYS}.error.unreachable_file`,
};

// What those texts name, as the interface names it.
const otherRoadWords = () => ({
  export: copy("settings.local_data.export"),
  settings: copy("nav.settings"),
  network: copy("settings.section.network"),
  manual: copy("settings.network.mode.manual"),
});

const dayText = (day) => (day ? day : "");
const recordName = (name) => copy(`${KEYS}.device_name`, { name: name || copy("dashboard.device_card.unnamed") });

/**
 * Brings the usage an account keeps on the official cloud over to this
 * instance, in three steps: sign in to the official cloud, choose the devices,
 * and wait. The password goes to the local server and from there to the
 * official cloud, as it does for the binding; the token that comes back is
 * kept in memory for this dialog alone and is dropped when it closes.
 *
 * `getAccessToken` is the session accessor of the auth context, for this
 * instance. What came over shows on the Usage page, which reads the account's
 * devices afresh each time it opens. `onFromFile`, where it is given, opens
 * the import from a file in this window's place, offered where the official
 * cloud cannot help: it opens no history to the account, or it is out of
 * reach from this computer.
 */
export function OfficialImportDialog({ open, onOpenChange, getAccessToken, onFromFile }) {
  const { formatTokens } = useTokenFormat();
  // The day a device was registered is written in the interface's language.
  const locale = getCopyLocale();
  const [step, setStep] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  // The server's reason as well as the words for it: where the official cloud opens
  // no history to the account, the road that does not need it is offered.
  const [problemCode, setProblemCode] = useState(null);
  const report = (error) => {
    setProblemCode(error?.message || null);
    setProblem(reasonText(error));
  };
  const clearProblem = () => {
    setProblemCode(null);
    setProblem(null);
  };
  const [rows, setRows] = useState([]);
  const [span, setSpan] = useState({ from: "", to: "" });
  const [progress, setProgress] = useState("");
  const [result, setResult] = useState(null);
  // The official cloud's token, and the run in progress: neither is state,
  // so neither is shown or kept beyond this dialog.
  const official = useRef(null);
  const run = useRef(null);

  const session = useCallback(async () => {
    const token = await resolveAuthAccessTokenWithRetry({ getAccessToken });
    if (!token) throw Object.assign(new Error("sign_in_required"), { status: 401 });
    return token;
  }, [getAccessToken]);

  const close = (next) => {
    if (busy && next) return;
    if (run.current) run.current.abort();
    official.current = null;
    setPassword("");
    clearProblem();
    setProgress("");
    setStep("signin");
    onOpenChange(next);
  };

  // The account is signed in to first; its token then reads the official
  // cloud, and the page reads this instance for what is already here.
  const start = async (event) => {
    event.preventDefault();
    if (busy) return;
    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      report(new Error("invalid_official_email"));
      return;
    }
    if (!password) {
      report(new Error("invalid_official_password"));
      return;
    }
    clearProblem();
    setBusy(true);
    try {
      const { token } = await signInToOfficial({ email: trimmedEmail, password });
      setPassword("");
      const [here, there] = await Promise.all([
        session().then((accessToken) => listInstanceDevices(accessToken)),
        listOfficialDevices(token),
      ]);
      official.current = token;
      // A device that uploads here already would be counted twice; one
      // brought over before is brought over again for the days since.
      const namesHere = new Set(here.filter((device) => device.platform !== IMPORT_PLATFORM).map((device) => device.name.toLowerCase()));
      const recordsHere = new Set(here.filter((device) => device.platform === IMPORT_PLATFORM).map((device) => device.name.toLowerCase()));
      setRows(there.devices.map((device) => {
        const existsHere = namesHere.has(device.name.toLowerCase());
        return {
          device,
          name: device.name || copy("dashboard.device_card.unnamed"),
          existsHere,
          importedBefore: recordsHere.has(recordName(device.name).toLowerCase()),
          selected: device.totalTokens > 0 && !existsHere,
        };
      }));
      setSpan({ from: there.from, to: there.to });
      setStep("choose");
    } catch (error) {
      official.current = null;
      report(error);
    } finally {
      setBusy(false);
    }
  };

  const chosenCount = rows.filter((row) => row.selected).length;

  const bring = async () => {
    const chosen = rows.filter((row) => row.selected);
    if (busy || !chosen.length) return;
    if (!official.current) {
      setStep("signin");
      report(new Error("import_rejected"));
      return;
    }
    setBusy(true);
    clearProblem();
    setResult(null);
    const controller = new AbortController();
    run.current = controller;
    // The parts of this run are one upload, as far as the server is concerned.
    // Not a secure context (a dashboard over plain http): the server does
    // without the id.
    const uploadId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : undefined;
    const done = { devices: 0, tokens: 0, from: "", to: "" };
    try {
      const accessToken = await session();
      for (const row of chosen) {
        setProgress(copy(`${KEYS}.progress.reading`, { name: row.name }));
        const outcome = await importOfficialDevice({
          officialToken: official.current,
          accessToken,
          device: row.device,
          deviceName: recordName(row.name),
          from: span.from,
          to: span.to,
          timeZone: getBrowserTimeZone(),
          uploadId,
          signal: controller.signal,
          onProgress: ({ phase, done: finished, total }) => {
            setProgress(phase === "upload"
              ? copy(`${KEYS}.progress.uploading`, { name: row.name, done: finished, total })
              : copy(`${KEYS}.progress.reading`, { name: row.name }));
          },
        });
        if (outcome.rows > 0) {
          done.devices += 1;
          done.tokens += outcome.tokens;
          done.from = !done.from || outcome.from < done.from ? outcome.from : done.from;
          done.to = !done.to || outcome.to > done.to ? outcome.to : done.to;
        }
      }
      setResult(done);
      setStep("done");
    } catch (error) {
      report(error);
      // What came over before the trouble stays, and is said so.
      setResult(done.devices ? done : null);
      if (done.devices) setStep("done");
    } finally {
      run.current = null;
      setBusy(false);
    }
  };

  const otherRoad = problem ? OTHER_ROADS[problemCode] || null : null;

  return (
    <Dialog.Root open={open} onOpenChange={close}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/40 transition-opacity duration-200 ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Viewport className="fixed inset-0 z-[101] flex items-center justify-center p-4">
          <Dialog.Popup className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-oai-gray-200 dark:bg-oai-gray-950 dark:ring-oai-gray-800">
            <div className="flex items-start justify-between gap-4">
              <Dialog.Title className="text-base font-semibold text-oai-black dark:text-white">
                {copy(step === "choose" ? `${KEYS}.choose.title` : step === "done" ? `${KEYS}.done.title` : `${KEYS}.title`)}
              </Dialog.Title>
              <Dialog.Close disabled={busy} aria-label={copy("shared.dialog.close")} onClick={() => close(false)} className={CLOSE_CLASS}>
                <X size={18} aria-hidden />
              </Dialog.Close>
            </div>
            {step === "signin" ? (
              <>
                <Dialog.Description className="mt-2 text-sm leading-6 text-oai-gray-600 dark:text-oai-gray-300">
                  {copy(`${KEYS}.intro`)}
                </Dialog.Description>
                <form onSubmit={start} className="mt-4 flex flex-col gap-3" noValidate>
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
                  {/* Where the official cloud cannot help — it opens its
                      history to some accounts only, or it is out of reach
                      from here — what its desktop app saved of a machine
                      does not go through it. */}
                  {problem && otherRoad ? (
                    <div className="rounded-lg border border-oai-gray-200 p-3 dark:border-oai-gray-800">
                      <p className="text-sm leading-6 text-oai-gray-600 dark:text-oai-gray-300">
                        {copy(otherRoad, otherRoadWords())}
                      </p>
                      {onFromFile ? (
                        <Button type="button" variant="secondary" size="sm" className="mt-2" disabled={busy} onClick={onFromFile}>
                          {copy(`${KEYS}.action.from_file`)}
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => close(false)}>
                      {copy("shared.action.cancel")}
                    </Button>
                    <Button type="submit" size="sm" className="gap-1.5" disabled={busy}>
                      {busy ? <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden /> : null}
                      {copy(`${KEYS}.action.continue`)}
                    </Button>
                  </div>
                </form>
              </>
            ) : null}
            {step === "choose" ? (
              <>
                <Dialog.Description className="mt-2 text-sm leading-6 text-oai-gray-600 dark:text-oai-gray-300">
                  {copy(`${KEYS}.choose.body`, { from: span.from, to: span.to })}
                </Dialog.Description>
                {rows.length ? (
                  <ul className="mt-4 flex max-h-96 flex-col gap-2 overflow-y-auto" aria-label={copy(`${KEYS}.choose.list`)}>
                    {rows.map((row) => (
                      <li key={row.device.id}>
                        <label className="flex items-start gap-3 rounded-lg border border-oai-gray-200 p-3 dark:border-oai-gray-800">
                          <input
                            type="checkbox"
                            className="mt-0.5 size-4 accent-oai-brand-600"
                            checked={row.selected}
                            disabled={busy || row.device.totalTokens === 0}
                            onChange={(event) => setRows((list) => list.map((item) => (item === row ? { ...item, selected: event.target.checked } : item)))}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-oai-gray-900 dark:text-oai-gray-100">{row.name}</span>
                            <span className="block text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
                              {[row.device.platform, row.device.createdAt ? copy(`${KEYS}.device.created`, { date: new Date(row.device.createdAt).toLocaleDateString(locale, { dateStyle: "medium" }) }) : ""].filter(Boolean).join(" · ")}
                            </span>
                            <span className="block text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
                              {row.device.totalTokens > 0
                                ? copy(`${KEYS}.device.tokens`, { tokens: formatTokens(row.device.totalTokens) })
                                : copy(`${KEYS}.device.empty`)}
                            </span>
                            {row.existsHere ? <span className={BADGE_CLASS}>{copy(`${KEYS}.device.existsHere`)}</span> : null}
                            {row.importedBefore ? <span className={BADGE_CLASS}>{copy(`${KEYS}.device.importedBefore`)}</span> : null}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm leading-6 text-oai-gray-600 dark:text-oai-gray-300">{copy(`${KEYS}.none`)}</p>
                )}
                {problem ? (
                  <p role="alert" className="mt-3 text-sm leading-6 text-red-600 dark:text-red-400">{problem}</p>
                ) : null}
                <div className="mt-4 flex justify-end gap-2">
                  <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => close(false)}>
                    {copy("shared.action.cancel")}
                  </Button>
                  <Button type="button" size="sm" className="gap-1.5" disabled={busy || chosenCount === 0} onClick={bring}>
                    {busy ? <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden /> : null}
                    {copy(`${KEYS}.action.import`, { count: chosenCount })}
                  </Button>
                </div>
              </>
            ) : null}
            {step === "done" ? (
              <>
                <Dialog.Description className="mt-2 text-sm leading-6 text-oai-gray-600 dark:text-oai-gray-300">
                  {copy(`${KEYS}.done.body`, {
                    devices: result.devices,
                    tokens: formatTokens(result.tokens),
                    from: dayText(result.from),
                    to: dayText(result.to),
                    // What came over is on the server, so it shows in the
                    // account's scope only; the page and its options are
                    // named as the interface names them.
                    page: copy("nav.usage"),
                    scope: copy("usage.overview.scope_account"),
                    sync: copy("settings.account.cloudSync"),
                    settings: copy("nav.settings"),
                    cloud: copy("settings.section.cloud"),
                  })}
                </Dialog.Description>
                {problem ? (
                  <p role="alert" className="mt-3 text-sm leading-6 text-red-600 dark:text-red-400">{problem}</p>
                ) : null}
                <div className="mt-4 flex justify-end gap-2">
                  <Button type="button" size="sm" onClick={() => close(false)}>
                    {copy(`${KEYS}.action.close`)}
                  </Button>
                </div>
              </>
            ) : null}
            {busy && step === "choose" ? (
              <div className="mt-4 flex items-center gap-2 text-xs text-oai-gray-500 dark:text-oai-gray-400">
                <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden />
                <span role="status">{progress}</span>
                {run.current ? (
                  <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={() => run.current.abort()}>
                    {copy(`${KEYS}.action.stop`)}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
