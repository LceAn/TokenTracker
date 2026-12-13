import React, { useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Loader2, X } from "lucide-react";
import { copy, getCopyLocale } from "../../lib/copy";
import { resolveAuthAccessTokenWithRetry } from "../../lib/auth-token";
import { useTokenFormat } from "../../hooks/useTokenFormat";
import { OfficialImportError } from "../../lib/official-import";
import { importUsageFile, planUsageFileText, USAGE_FILE_MAX_BYTES } from "../../lib/usage-file-import";
import { OFFICIAL_IMPORT_CLOSE_CLASS as CLOSE_CLASS } from "./OfficialImportDialog.jsx";
import { Button } from "../../ui/components/Button.jsx";

const KEYS = "settings.account.file_import";
// The upload is the one the official cloud's import goes through, so what can
// go wrong with it is said with that import's words.
const SHARED = "settings.account.official.import";

const TEXT_CLASS = "text-sm leading-6 text-oai-gray-600 dark:text-oai-gray-300";

const REASONS = {
  import_file_invalid: `${KEYS}.error.file`,
  import_file_empty: `${KEYS}.error.empty`,
  import_file_large: `${KEYS}.error.large`,
  import_instance_unreachable: `${SHARED}.error.instanceUnreachable`,
  import_instance_rejected: `${SHARED}.error.instance`,
  import_instance_changed: `${SHARED}.error.instanceChanged`,
  import_cancelled: `${SHARED}.error.cancelled`,
};

// The button that saves such a file, and where it is: named as the interface names them.
const exportButton = () => ({
  export: copy("settings.local_data.export"),
  settings: copy("nav.settings"),
  data: copy("settings.local_data.title"),
});

function reasonText(error) {
  const code = error?.message;
  if (REASONS[code]) return copy(REASONS[code], code === "import_file_invalid" ? exportButton() : undefined);
  return copy(`${SHARED}.error.generic`);
}

/**
 * Brings the usage a file holds over to this instance: what a desktop app
 * saves with "Export this device" — the official app's, or this app's, which
 * writes the same file. The page reads the file on this device and hands the
 * rows to the instance the way every device uploads, so no local server is
 * needed and it works on a hosted site too.
 *
 * Of a file from this very machine only the days are brought that its own
 * history lacks, where the desktop app can say which those are; see
 * `usage-file-import.js`.
 *
 * `getAccessToken` is the session accessor of the auth context, for this
 * instance. What came over shows on the Usage page, which reads the account's
 * devices afresh each time it opens.
 */
export function UsageFileImportDialog({ open, onOpenChange, getAccessToken }) {
  const { formatTokens } = useTokenFormat();
  // When the file was saved is written in the interface's language.
  const locale = getCopyLocale();
  const fileInput = useRef(null);
  // choose | confirm | busy | done
  const [step, setStep] = useState("choose");
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const [progress, setProgress] = useState("");
  const [result, setResult] = useState(null);
  const run = useRef(null);

  const reset = () => {
    setPlan(null);
    setProblem(null);
    setProgress("");
    setResult(null);
    setStep("choose");
  };

  const close = (next) => {
    if (busy && next) return;
    if (run.current) run.current.abort();
    reset();
    onOpenChange(next);
  };

  const choose = async (file) => {
    if (!file || busy) return;
    setPlan(null);
    setProblem(null);
    setResult(null);
    setBusy(true);
    try {
      if (file.size > USAGE_FILE_MAX_BYTES) throw new OfficialImportError("import_file_large");
      setPlan(await planUsageFileText(await file.text()));
      setStep("confirm");
    } catch (error) {
      setStep("choose");
      setProblem(reasonText(error));
    } finally {
      setBusy(false);
    }
  };

  // What is already on the instance stays should the run stop part-way, and
  // bringing the same file over again adds nothing twice: so a run that did not
  // finish ends on the same question, and can be started again.
  const bring = async () => {
    if (busy || !plan) return;
    setBusy(true);
    setProblem(null);
    setResult(null);
    setStep("busy");
    const controller = new AbortController();
    run.current = controller;
    // The parts of this run are one upload, as far as the server is concerned.
    // Not a secure context (a dashboard over plain http): the server does
    // without the id.
    const uploadId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : undefined;
    try {
      const accessToken = await resolveAuthAccessTokenWithRetry({ getAccessToken });
      if (!accessToken) throw Object.assign(new Error("sign_in_required"), { status: 401 });
      const outcome = await importUsageFile({
        accessToken,
        plan,
        uploadId,
        signal: controller.signal,
        deviceName: copy(`${KEYS}.device_name`, { name: plan.machine.name }),
        onProgress: (done, total) => setProgress(copy(`${KEYS}.progress.uploading`, { done, total })),
      });
      setResult(outcome);
      setStep("done");
    } catch (error) {
      setProblem(reasonText(error));
      setStep("confirm");
    } finally {
      run.current = null;
      setBusy(false);
    }
  };

  const machine = plan?.machine;
  const skipped = plan?.skipped || 0;
  const nothing = plan?.mode === "nothing";
  const whole = plan?.whole;
  const brought = plan?.brought;

  return (
    <Dialog.Root open={open} onOpenChange={close}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/40 transition-opacity duration-200 ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Viewport className="fixed inset-0 z-[101] flex items-center justify-center p-4">
          <Dialog.Popup className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-oai-gray-200 dark:bg-oai-gray-950 dark:ring-oai-gray-800">
            <div className="flex items-start justify-between gap-4">
              <Dialog.Title className="text-base font-semibold text-oai-black dark:text-white">
                {copy(step === "done" ? `${SHARED}.done.title` : `${KEYS}.title`)}
              </Dialog.Title>
              <Dialog.Close disabled={busy} aria-label={copy("shared.dialog.close")} onClick={() => close(false)} className={CLOSE_CLASS}>
                <X size={18} aria-hidden />
              </Dialog.Close>
            </div>
            {step === "choose" ? (
              <>
                <Dialog.Description className={`mt-2 ${TEXT_CLASS}`}>{copy(`${KEYS}.intro`, exportButton())}</Dialog.Description>
                {problem ? (
                  <p role="alert" className="mt-3 text-sm leading-6 text-red-600 dark:text-red-400">{problem}</p>
                ) : null}
                <div className="mt-4 flex justify-end gap-2">
                  <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => close(false)}>
                    {copy("shared.action.cancel")}
                  </Button>
                  <Button type="button" size="sm" className="gap-1.5" disabled={busy} onClick={() => fileInput.current?.click()}>
                    {busy ? <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden /> : null}
                    {copy(`${KEYS}.action.choose`)}
                  </Button>
                  <input
                    ref={fileInput}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    aria-label={copy(`${KEYS}.action.choose`)}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      choose(file);
                    }}
                  />
                </div>
              </>
            ) : null}
            {plan && machine ? (
              <>
                <div className={`mt-4 space-y-2 ${TEXT_CLASS}`}>
                  <p className="font-medium text-oai-gray-900 dark:text-oai-gray-100">{[machine.name, machine.platform].filter(Boolean).join(" · ")}</p>
                  {plan.exportedAt ? (
                    <p>{copy(`${KEYS}.file.exported`, { time: new Date(plan.exportedAt).toLocaleString(locale) })}</p>
                  ) : null}
                  <p>{copy(`${KEYS}.file.summary`, { tokens: formatTokens(whole.tokens), from: whole.from, to: whole.to })}</p>
                  {skipped ? (
                    <p>{copy(`${KEYS}.file.skipped`, { count: skipped })}</p>
                  ) : null}
                  {nothing ? (
                    <p>{copy(`${KEYS}.file.own_nothing`)}</p>
                  ) : null}
                  {plan.mode === "missing-days" ? (
                    <p>{copy(`${KEYS}.file.own_days`, { tokens: formatTokens(brought.tokens), from: brought.from, to: brought.to })}</p>
                  ) : null}
                  {plan.mode === "whole" && plan.own ? (
                    <p>{copy(`${KEYS}.file.own_whole`, { page: copy("nav.usage") })}</p>
                  ) : null}
                  {plan.mode === "whole" && !plan.own ? (
                    <p>{copy(`${KEYS}.file.whole`, { name: copy(`${KEYS}.device_name`, { name: machine.name }), page: copy("nav.usage") })}</p>
                  ) : null}
                </div>
                {step === "confirm" && problem ? (
                  <p role="alert" className="mt-3 text-sm leading-6 text-red-600 dark:text-red-400">{problem}</p>
                ) : null}
                {step === "confirm" ? (
                  <div className="mt-4 flex justify-end gap-2">
                    {nothing ? (
                      <Button type="button" size="sm" onClick={() => close(false)}>
                        {copy(`${SHARED}.action.close`)}
                      </Button>
                    ) : (
                      <>
                        <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => close(false)}>
                          {copy("shared.action.cancel")}
                        </Button>
                        <Button type="button" size="sm" onClick={bring}>
                          {copy(`${KEYS}.action.import`, { tokens: formatTokens(brought.tokens) })}
                        </Button>
                      </>
                    )}
                  </div>
                ) : null}
                {step === "busy" ? (
                  <div className="mt-4 flex items-center gap-2 text-xs text-oai-gray-500 dark:text-oai-gray-400">
                    <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden />
                    <span role="status">{progress}</span>
                    {run.current ? (
                      <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={() => run.current.abort()}>
                        {copy(`${SHARED}.action.stop`)}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : null}
            {step === "done" && result ? (
              <>
                <Dialog.Description className={`mt-2 ${TEXT_CLASS}`}>
                  {copy(`${KEYS}.done.body`, {
                    tokens: formatTokens(result.tokens),
                    from: result.from,
                    to: result.to,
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
                <div className="mt-4 flex justify-end gap-2">
                  <Button type="button" size="sm" onClick={() => close(false)}>
                    {copy(`${SHARED}.action.close`)}
                  </Button>
                </div>
              </>
            ) : null}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
