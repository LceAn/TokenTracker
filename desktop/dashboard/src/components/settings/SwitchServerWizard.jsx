import React, { useEffect, useId, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Loader2, X } from "lucide-react";
import { copy } from "../../lib/copy";
import { isNativeWindowsApp } from "../../lib/native-bridge.js";
import { cn } from "../../lib/cn";
import { Button } from "../../ui/components/Button.jsx";

// The floor the local server enforces as well. An instance may ask for more
// or for certain characters, and then says so in its refusal.
const MIN_PASSWORD = 8;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CREATE = "create";
const EXISTING = "existing";

const POPUP_CLASS =
  "relative w-full max-w-lg rounded-2xl border border-oai-gray-200 bg-white p-6 shadow-2xl dark:border-oai-gray-800 dark:bg-oai-gray-950";
const CLOSE_CLASS =
  "inline-flex size-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md border-0 bg-transparent p-0 text-oai-gray-500 transition-colors hover:bg-oai-gray-100 hover:text-oai-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-oai-gray-500 disabled:cursor-wait disabled:opacity-40 dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-oai-white";
const FIELD_CLASS =
  "w-full rounded-lg border border-oai-gray-200 bg-oai-gray-50 px-3 py-2 text-sm text-oai-black placeholder-oai-gray-400 focus:outline-none focus:ring-2 focus:ring-oai-brand-500 disabled:opacity-60 dark:border-oai-gray-800 dark:bg-oai-gray-900 dark:text-white dark:placeholder-oai-gray-600";
const NOTE_CLASS =
  "rounded-lg border border-oai-gray-200 bg-oai-gray-50 px-3 py-2 text-xs leading-5 text-oai-gray-700 dark:border-oai-gray-800 dark:bg-oai-gray-900/50 dark:text-oai-gray-300";
const LABEL_CLASS = "text-xs font-medium text-oai-gray-500 dark:text-oai-gray-400";
const PRIMARY_BUTTON_CLASS = "gap-1.5";

export function signupErrorText(error, target) {
  switch (error?.message) {
    case "email_taken": return copy("settings.instance.wizard.error.emailTaken", { target });
    case "instance_unreachable": return copy("settings.instance.wizard.error.unreachable", { target });
    case "invalid_signup_email": return copy("settings.instance.wizard.error.email");
    case "invalid_signup_password": return copy("login.password_hint", { min: String(MIN_PASSWORD) });
    case "signup_rate_limited": return copy("settings.instance.wizard.error.rateLimited", { target });
    // The instance's own words name the rule that was not met.
    case "signup_rejected":
      return error.detail
        ? copy("settings.instance.wizard.error.rejectedWithMessage", { target, message: error.detail })
        : copy("settings.instance.wizard.error.rejected", { target });
    default: return copy("settings.instance.error.generic");
  }
}

function Choice({ id, name, selected, title, body, onSelect }) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
        selected
          ? "border-oai-gray-900 bg-oai-gray-50 dark:border-white dark:bg-oai-gray-900"
          : "border-oai-gray-200 hover:border-oai-gray-400 dark:border-oai-gray-800 dark:hover:border-oai-gray-600",
      )}
    >
      <input
        type="radio"
        name={name}
        value={id}
        checked={selected}
        onChange={() => onSelect(id)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className={cn(
          "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 peer-focus-visible:ring-2 peer-focus-visible:ring-oai-brand-500 peer-focus-visible:ring-offset-2 dark:peer-focus-visible:ring-offset-oai-gray-950",
          selected ? "border-oai-gray-900 dark:border-white" : "border-oai-gray-300 dark:border-oai-gray-600",
        )}
      >
        {selected ? <span className="h-2 w-2 rounded-full bg-oai-gray-900 dark:bg-white" /> : null}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-oai-gray-900 dark:text-oai-gray-100">{title}</span>
        <span className="mt-0.5 block text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">{body}</span>
      </span>
    </label>
  );
}

function WorkingLabel({ label }) {
  return (
    <>
      <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden />
      {label}
    </>
  );
}

function WizardBody({ target, account, syncOn, busy, error, inline, titleId, onCreate, onSwitch, onClose }) {
  const Title = inline ? "h2" : Dialog.Title;
  const Description = inline ? "p" : Dialog.Description;
  const descriptionId = useId();
  const groupId = useId();
  const formId = useId();
  const [choice, setChoice] = useState(CREATE);
  const [email, setEmail] = useState(account.email);
  const [name, setName] = useState(account.name);
  const [password, setPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [problem, setProblem] = useState(null);
  const working = creating || busy;
  const official = target.kind === "official";
  const { label } = target;

  // The account is opened first; the switch follows only once it exists, so a
  // refusal leaves the client where it is.
  const createAndSwitch = async (event) => {
    event.preventDefault();
    if (working) return;
    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setProblem(copy("settings.instance.wizard.error.email"));
      return;
    }
    if (password.length < MIN_PASSWORD) {
      setProblem(copy("login.password_hint", { min: String(MIN_PASSWORD) }));
      return;
    }
    setProblem(null);
    setCreating(true);
    try {
      const { verification } = await onCreate({ email: trimmedEmail, password, name: name.trim() });
      onSwitch({ created: true, email: trimmedEmail, verification });
    } catch (reason) {
      setProblem(signupErrorText(reason, label));
      setCreating(false);
    }
  };

  return (
    <div data-settings-panel="cloud" className="min-w-0">
      <div className="mb-3 flex min-h-11 items-center justify-between gap-4">
        <Title id={titleId} className="min-w-0 text-lg font-semibold text-oai-black dark:text-oai-white">
          {copy("settings.instance.wizard.title", { target: label })}
        </Title>
        {inline ? (
          <button type="button" onClick={onClose} disabled={busy} aria-label={copy("shared.dialog.close")} className={CLOSE_CLASS}>
            <X size={18} aria-hidden />
          </button>
        ) : (
          <Dialog.Close disabled={busy} aria-label={copy("shared.dialog.close")} className={CLOSE_CLASS}>
            <X size={18} aria-hidden />
          </Dialog.Close>
        )}
      </div>

      <Description id={descriptionId} className="text-sm leading-6 text-oai-gray-600 dark:text-oai-gray-300">
        {copy("settings.instance.wizard.signOutNote", { current: account.label })}
      </Description>

      {official ? (
        <p className={cn(NOTE_CLASS, "mt-4")}>{copy("settings.instance.wizard.officialNote")}</p>
      ) : (
        <>
          <div role="radiogroup" aria-labelledby={groupId} className="mt-4 flex flex-col gap-2">
            <p id={groupId} className="sr-only">
              {copy("settings.instance.wizard.choiceLabel")}
            </p>
            <Choice
              id={CREATE}
              name="switch-server-choice"
              selected={choice === CREATE}
              onSelect={(next) => { setChoice(next); setProblem(null); }}
              title={copy("settings.instance.wizard.create.title")}
              body={copy("settings.instance.wizard.create.body", { target: label })}
            />
            <Choice
              id={EXISTING}
              name="switch-server-choice"
              selected={choice === EXISTING}
              onSelect={(next) => { setChoice(next); setProblem(null); }}
              title={copy("settings.instance.wizard.existing.title")}
              body={copy("settings.instance.wizard.existing.body", { target: label })}
            />
          </div>

          {choice === CREATE ? (
            <form id={formId} onSubmit={createAndSwitch} className="mt-4 flex flex-col gap-3" noValidate>
              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLASS}>{copy("login.field.email")}</span>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  spellCheck={false}
                  maxLength={254}
                  disabled={working}
                  className={FIELD_CLASS}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLASS}>{copy("login.field.name")}</span>
                <input
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="off"
                  maxLength={100}
                  disabled={working}
                  className={FIELD_CLASS}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLASS}>{copy("settings.instance.wizard.create.password")}</span>
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  maxLength={256}
                  disabled={working}
                  aria-describedby={`${formId}-password-hint`}
                  className={FIELD_CLASS}
                />
              </label>
              <p id={`${formId}-password-hint`} className="text-xs leading-5 text-oai-gray-400 dark:text-oai-gray-600">
                {copy("login.password_hint", { min: String(MIN_PASSWORD) })}
              </p>
            </form>
          ) : null}
        </>
      )}

      {problem ? (
        <p role="alert" className="mt-4 text-sm leading-6 text-red-600 dark:text-red-400">{problem}</p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-4 text-sm leading-6 text-red-600 dark:text-red-400">{error}</p>
      ) : null}

      <div className="mt-5 flex justify-end gap-2">
        <Button type="button" variant="secondary" size="sm" disabled={working} onClick={onClose}>
          {copy("shared.action.cancel")}
        </Button>
        {official || choice === EXISTING ? (
          <Button type="button" size="sm" className={PRIMARY_BUTTON_CLASS} disabled={working} onClick={() => onSwitch(null)}>
            {busy ? React.createElement(WorkingLabel, { label: copy("settings.instance.wizard.switching") }) : copy("settings.instance.wizard.submit")}
          </Button>
        ) : (
          <Button type="submit" form={formId} size="sm" className={PRIMARY_BUTTON_CLASS} disabled={working}>
            {busy
              ? React.createElement(WorkingLabel, { label: copy("settings.instance.wizard.switching") })
              : creating
                ? React.createElement(WorkingLabel, { label: copy("settings.instance.wizard.creating") })
                : copy("settings.instance.wizard.create.submit")}
          </Button>
        )}
      </div>

      <p className="mt-4 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
        {copy(syncOn ? "settings.instance.wizard.syncNoteOn" : "settings.instance.wizard.syncNoteOff", {
          label: copy("settings.account.cloudSync"),
        })}
      </p>
    </div>
  );
}

/**
 * What a signed-in user sees before the client moves to another server. Each
 * server keeps its own accounts, so the switch ends the current session. For
 * a server this fork runs or the user does, the wizard offers to open an
 * account there first, with the email and name of the account being left and
 * a password the user chooses; or to switch and sign in to an account that
 * already exists. For the official cloud it states the free tier's limits and
 * switches.
 *
 * `target` is { kind: "official" | "hosted" | "custom", label }; `account` is
 * { label, email, name }. `onCreate({ email, password, name })` opens the
 * account and resolves to { verification }; `onSwitch(outcome)` performs the
 * switch, with outcome null when no account was opened.
 *
 * Web/macOS: base-ui Dialog portaled to the page, like the confirm it
 * replaces. Windows WebView2: body portals with position:fixed do not present
 * in the transparent composition (see BadgeDetailModal), so it renders inline.
 */
export function SwitchServerWizard({
  open,
  target,
  account,
  syncOn = false,
  busy = false,
  error = null,
  onCreate,
  onSwitch,
  onCancel,
}) {
  const inline = isNativeWindowsApp();
  const titleId = useId();

  useEffect(() => {
    if (!inline || !open || busy) return undefined;
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onCancel();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [inline, open, busy, onCancel]);

  if (!open || !target) return null;

  const body = (
    <WizardBody
      target={target}
      account={account}
      syncOn={syncOn}
      busy={busy}
      error={error}
      inline={inline}
      titleId={titleId}
      onCreate={onCreate}
      onSwitch={onSwitch}
      onClose={onCancel}
    />
  );

  if (inline) {
    return (
      <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onCancel} aria-hidden />
        <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={cn(POPUP_CLASS, "max-h-[calc(100dvh-2rem)] overflow-y-auto")}>
          {body}
        </div>
      </div>
    );
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(next) => {
        if (!next && !busy) onCancel();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/40 transition-opacity duration-200 ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Viewport className="fixed inset-0 z-[101] flex items-center justify-center overflow-y-auto overscroll-contain p-4">
          <Dialog.Popup
            aria-modal="true"
            className={cn(POPUP_CLASS, "max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain")}
          >
            {body}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
