import React, { useEffect, useRef, useState } from "react";
import { BookOpen, Loader2, Server } from "lucide-react";
import { copy, getCopyLocale } from "../../lib/copy";
import { REPO_URL } from "../../lib/release-repo";
import { resetInsforgeClientForInstanceChange } from "../../lib/insforge-config";
import { rememberInstanceSwitch } from "../../lib/instance-switch-notice";
import { Select } from "../../ui/components";
import { SETTINGS_INPUT_CLASS } from "./Controls.jsx";
import { Button } from "../../ui/components/Button.jsx";
import { ConfirmModal } from "../../ui/components/ConfirmModal.jsx";
import { InstanceSwitchNotice } from "./InstanceSwitchNotice.jsx";
import { SwitchServerWizard } from "./SwitchServerWizard.jsx";

const OFFICIAL = "official";
const CUSTOM = "custom";

const ERROR_COPY_KEYS = {
  invalid_instance_url: "settings.instance.error.url",
  instance_anon_key_required: "settings.instance.error.keyRequired",
  invalid_instance_anon_key: "settings.instance.error.keyInvalid",
};

const SELF_HOSTING_GUIDE = {
  chinese: `${REPO_URL}/blob/main/server/README.md`,
  default: `${REPO_URL}/blob/main/server/README.en.md`,
};

function selfHostingGuideUrl() {
  const locale = getCopyLocale();
  return locale === "zh-CN" || locale === "zh-TW"
    ? SELF_HOSTING_GUIDE.chinese
    : SELF_HOSTING_GUIDE.default;
}

function errorMessage(error) {
  const key = ERROR_COPY_KEYS[error?.message];
  return key ? copy(key) : copy("settings.instance.error.generic");
}

// Bare domains are the natural way people type an address; treat them as
// https instead of rejecting them server-side.
function normalizeBaseUrlInput(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed || trimmed.includes("://")) return trimmed;
  return `https://${trimmed}`;
}

function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return String(url || "");
  }
}

// The address a choice is known by in the list, under its name: the names
// alone do not tell two deployments apart. An instance this fork runs is
// named by where its web page is, which is the address people know it by.
function addressOf(entry) {
  return hostOf(entry.dashboardUrl || entry.baseUrl);
}

// The list of choices is opened from one button that names the current
// server. The address after the name is set off a little from it, unless the
// text already opens with a bracket of its own that carries that space.
function hostSuffix(host) {
  const text = copy("settings.instance.withHost", { host });
  return /^[\u3000-\u303f\uff00-\uffef]/.test(text) ? text : ` ${text}`;
}

// Trailing-slash-equivalent addresses are the same server server-side
// (normalizeInstanceBaseUrl strips them), so compare normalized values.
function sameServer(a, b) {
  return String(a || "").trim().replace(/\/+$/, "") === String(b || "").trim().replace(/\/+$/, "");
}

// How the switch wizard names a server and what it needs to open an account
// there. A hosted instance goes by its preset's name; a self-hosted address
// carries the key typed beside it.
function targetOf(payload, config) {
  if (payload.preset) {
    return { kind: "hosted", label: copy("settings.instance.option.hosted"), preset: payload.preset };
  }
  if (sameServer(payload.baseUrl, config.officialUrl)) {
    return { kind: "official", label: copy("settings.instance.official") };
  }
  return {
    kind: "custom",
    label: hostOf(payload.baseUrl),
    baseUrl: payload.baseUrl,
    anonKey: payload.anonKey || "",
  };
}

function serverLabel(selection, config) {
  if (selection === OFFICIAL) return copy("settings.instance.official");
  if (selection !== CUSTOM) return copy("settings.instance.option.hosted");
  return hostOf(config.baseUrl);
}

// Which of the choices the current server is: the official cloud, one of the
// instances this fork runs, or somebody's own deployment. A preset the page
// was not told about counts as the last one, so it still has a choice.
function selectionOf(config) {
  if (!config.custom) return OFFICIAL;
  return config.presets?.some((entry) => entry.id === config.preset) ? config.preset : CUSTOM;
}

const OFFICIAL_BADGE_CLASS =
  "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400";
const SELF_HOSTED_BADGE_CLASS =
  "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium border-oai-gray-200 bg-oai-gray-50 text-oai-gray-700 dark:border-oai-gray-800 dark:bg-oai-gray-800/60 dark:text-oai-gray-300";

/**
 * Cloud server picker: sits at the top of the Cloud card and says which
 * cloud the client talks to. A list to open with the official cloud, an
 * instance this fork runs, or a self-hosted deployment whose address the
 * user enters — each named with its address, since the names alone do not
 * tell servers apart.
 * `instance` is the value of useInstanceSettings(), shared with the card.
 * `account` is { email, name } of the signed-in account, which the switch
 * wizard offers to carry to the next server; `syncOn` is whether usage is
 * being uploaded, which decides what the wizard promises about the data.
 */
export function InstancePicker({
  instance,
  signedIn = false,
  account = { email: "", name: "" },
  syncOn = false,
}) {
  const { available, loading, config, save, test, createAccount } = instance;
  const [baseUrl, setBaseUrl] = useState("");
  const [anonKey, setAnonKey] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [applied, setApplied] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  // A switch to another server, waiting on the wizard, and a new key for the
  // current server, waiting on a plain confirmation.
  const [pendingSwitch, setPendingSwitch] = useState(null);
  const [pendingRekey, setPendingRekey] = useState(null);
  const [health, setHealth] = useState(null);
  // Live mirror of the effective probe target (field value or official URL):
  // async completions compare against this instead of the render-time closure.
  const currentTargetRef = useRef("");

  const selection = selectionOf(config);
  const presets = config.presets || [];
  const activePreset = presets.find((entry) => entry.id === config.preset) || null;
  const isCustom = selection === CUSTOM;

  useEffect(() => {
    if (!available) return;
    setBaseUrl(isCustom ? config.baseUrl : "");
    currentTargetRef.current = config.custom ? config.baseUrl : config.officialUrl;
    setAnonKey("");
  }, [available, config.baseUrl, config.custom, config.officialUrl, isCustom]);

  // One silent probe of the active server on load, so a downed self-hosted
  // instance is visible at a glance instead of surfacing as vague login or
  // sync failures elsewhere.
  useEffect(() => {
    setHealth(null);
    // Opening Settings on a local-only machine must not contact the cloud
    // (upstream v1.5.56).
    if (!available || !signedIn || !config.baseUrl) return undefined;
    let active = true;
    test(config.baseUrl)
      .then((result) => {
        if (active) setHealth(result.reachable ? "reachable" : "unreachable");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [available, signedIn, config.baseUrl, test]);

  // A pending availability check is not the same as an unavailable API: show a
  // loading line until the probe settles, and only render nothing once the
  // local API is known to be absent (public deploys, older embedded servers).
  if (!available && loading) {
    return (
      <p role="status" className="pb-3 text-xs text-oai-gray-500 dark:text-oai-gray-400">
        <Loader2 size={12} className="mr-1 inline motion-safe:animate-spin" aria-hidden />
        {copy("settings.instance.loading")}
      </p>
    );
  }
  if (!available) return null;

  const persist = async (payload, notice) => {
    setBusy(true);
    setError(null);
    setTestResult(null);
    try {
      await save(payload);
      // Only now, with the new server saved, is there a switch to tell the
      // page about after the reload.
      if (notice) rememberInstanceSwitch(notice);
      setApplied(true);
      // Drop the SDK session for the old instance, then reload so the
      // freshly injected runtime config (new baseUrl + anon key) takes over.
      resetInsforgeClientForInstanceChange();
      window.setTimeout(() => window.location.reload(), 600);
    } catch (reason) {
      // Saved, but the old server's session could not be cleared: the page's
      // client belongs to the server just left all the same (upstream v1.5.56).
      if (reason?.message === "instance_cleanup_failed") resetInsforgeClientForInstanceChange();
      setError(errorMessage(reason));
      setBusy(false);
    }
  };

  // Switching servers — or changing the anon key on the current one — drops
  // the signed-in session: every server keeps its own accounts, and a new key
  // invalidates the session material. A signed-in user therefore goes through
  // the wizard for another server, and a confirmation for a new key here;
  // anything else applies immediately. A switch is remembered for the page
  // that comes back after the reload whether the user was signed in or not:
  // that page comes back signed out on the new server and asks about signing
  // in there at once (InstanceSwitchSignIn).
  const request = (payload) => {
    if (!signedIn) {
      const target = sameServer(payload.baseUrl, config.baseUrl) ? null : targetOf(payload, config);
      persist(payload, target ? { label: target.label, kind: target.kind } : undefined);
      return;
    }
    if (!sameServer(payload.baseUrl, config.baseUrl)) {
      setPendingSwitch({ payload, target: targetOf(payload, config) });
      return;
    }
    if (payload.anonKey) {
      setPendingRekey(payload);
      return;
    }
    persist(payload);
  };

  const switchPending = (outcome) => {
    const current = pendingSwitch;
    if (!current) return;
    setPendingSwitch(null);
    persist(current.payload, {
      label: current.target.label,
      kind: current.target.kind,
      email: outcome?.created ? outcome.email : null,
      created: Boolean(outcome?.created),
      verification: Boolean(outcome?.verification),
    });
  };

  // The account is opened on the server being switched to: by preset name,
  // or at the typed address with the key typed beside it.
  const createOnTarget = (fields) => {
    const current = pendingSwitch;
    if (!current) return Promise.reject(new Error("settings.instance.error.generic"));
    const target = current.target.kind === "hosted"
      ? { preset: current.target.preset }
      : { baseUrl: current.target.baseUrl, anonKey: current.target.anonKey };
    return createAccount(target, fields);
  };

  const choose = (id) => {
    if (busy || applied || id === selection) return;
    // "Self-hosted" is not a server yet: it opens the form that names one.
    if (id === CUSTOM) {
      setEditing(true);
      setApplied(false);
      setError(null);
      return;
    }
    const preset = presets.find((entry) => entry.id === id);
    request(preset ? { preset: preset.id } : { baseUrl: config.officialUrl });
  };

  const runTest = async () => {
    const target = normalizeBaseUrlInput(baseUrl) || config.officialUrl;
    if (target !== baseUrl) setBaseUrl(target);
    currentTargetRef.current = target;
    setTesting(true);
    setTestResult(null);
    setError(null);
    try {
      const result = await test(target);
      // Discard a result that no longer matches the field: the closure's
      // baseUrl is stale after the await, so compare against a ref that the
      // input's onChange keeps current.
      if (currentTargetRef.current === target) setTestResult(result);
    } catch (reason) {
      if (currentTargetRef.current === target) setError(errorMessage(reason));
    } finally {
      setTesting(false);
    }
  };

  const options = [
    { value: OFFICIAL, label: copy("settings.instance.official"), description: hostOf(config.officialUrl) },
    ...presets.map((entry) => ({ value: entry.id, label: copy("settings.instance.option.hosted"), description: addressOf(entry) })),
    {
      value: CUSTOM,
      label: copy("settings.instance.option.custom"),
      description: isCustom ? hostOf(config.baseUrl) : copy("settings.instance.option.customHint"),
    },
  ];
  // The current server's address, to say it on the button as the list does.
  const selectionHost = selection === OFFICIAL
    ? hostOf(config.officialUrl)
    : selection === CUSTOM
      ? (isCustom ? hostOf(config.baseUrl) : "")
      : (activePreset ? addressOf(activePreset) : "");

  return (
    <div className="pb-3">
      <InstanceSwitchNotice signedIn={signedIn} />
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <span className="text-sm font-medium text-oai-gray-700 dark:text-oai-gray-300">
          {copy("settings.instance.title")}
        </span>
        <Select
          value={selection}
          onValueChange={choose}
          disabled={busy || applied}
          options={options}
          ariaLabel={copy("settings.instance.title")}
          valueDescription={selectionHost ? hostSuffix(selectionHost) : null}
          className="max-w-full px-3 py-1.5 text-xs font-medium"
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
        {config.configurationError ? (
          <span className="text-red-600 dark:text-red-400">
            {config.configurationError === "instance_cleanup_failed"
              ? copy("settings.instance.error.cleanup")
              : copy("settings.instance.error.invalidConfig")}
          </span>
        ) : null}
        {selection === OFFICIAL ? (
          <span className={OFFICIAL_BADGE_CLASS}>{copy("settings.instance.badge.official")}</span>
        ) : null}
        {activePreset ? (
          <>
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              {copy("cloud.hosted.free_forever")}
            </span>
            <span>{copy("cloud.hosted.note")}</span>
            <span className="break-all">{hostOf(config.baseUrl)}</span>
          </>
        ) : null}
        {isCustom ? (
          <>
            <Server className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="break-all">{config.baseUrl}</span>
            <span className={SELF_HOSTED_BADGE_CLASS}>{copy("settings.instance.badge.selfHosted")}</span>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy || applied || editing}
              onClick={() => {
                setEditing(true);
                setApplied(false);
                setError(null);
              }}
            >
              {copy("settings.instance.action.edit")}
            </Button>
          </>
        ) : null}
        {selection !== OFFICIAL && health ? (
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium ${
              health === "reachable"
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-600 dark:text-red-400"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${health === "reachable" ? "bg-emerald-500" : "bg-red-500"}`}
              aria-hidden
            />
            {copy(health === "reachable" ? "settings.instance.health.ok" : "settings.instance.health.unreachable")}
          </span>
        ) : null}
      </div>
      {editing ? (
        <div className="mt-3 flex flex-col gap-3 rounded-lg border border-oai-gray-200 p-3 dark:border-oai-gray-800">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-oai-gray-900 dark:text-oai-gray-200">
              {copy("settings.instance.field.url")}
            </span>
            <input
              type="url"
              value={baseUrl}
              onChange={(event) => {
                setBaseUrl(event.target.value);
                // An edited address invalidates any earlier probe result, and
                // in-flight completions compare against this ref, not the
                // stale closure value.
                currentTargetRef.current = normalizeBaseUrlInput(event.target.value) || config.officialUrl;
                setTestResult(null);
              }}
              placeholder={config.officialUrl}
              spellCheck={false}
              autoComplete="off"
              className={SETTINGS_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-oai-gray-900 dark:text-oai-gray-200">
              {copy("settings.instance.field.anonKey")}
            </span>
            <input
              type="text"
              value={anonKey}
              onChange={(event) => setAnonKey(event.target.value)}
              placeholder={copy("settings.instance.field.anonKeyPlaceholder")}
              spellCheck={false}
              autoComplete="off"
              aria-describedby="settings-instance-anon-key-hint"
              className={SETTINGS_INPUT_CLASS}
            />
          </label>
          <p id="settings-instance-anon-key-hint" className="text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
            {copy("settings.instance.field.anonKeyHint")}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              disabled={busy || applied || !baseUrl.trim()}
              onClick={() => {
                const target = normalizeBaseUrlInput(baseUrl);
                if (target !== baseUrl) setBaseUrl(target);
                request({ baseUrl: target, anonKey });
              }}
            >
              {busy || applied ? (
                <>
                  <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden />
                  {copy("settings.instance.applying")}
                </>
              ) : (
                copy("settings.instance.action.save")
              )}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={testing || busy || applied}
              onClick={runTest}
            >
              {testing ? (
                <>
                  <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden />
                  {copy("settings.instance.testing")}
                </>
              ) : (
                copy("settings.instance.action.test")
              )}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy || applied}
              onClick={() => {
                setEditing(false);
                setError(null);
                setTestResult(null);
                setBaseUrl(isCustom ? config.baseUrl : "");
                setAnonKey("");
              }}
            >
              {copy("shared.action.cancel")}
            </Button>
          </div>
          {testResult ? (
            <p
              role="status"
              className={`text-xs ${testResult.reachable ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}
            >
              {testResult.reachable
                ? copy("settings.instance.test.ok", { status: testResult.status ?? "—" })
                : copy("settings.instance.test.unreachable")}
            </p>
          ) : null}
          <a
            href={selfHostingGuideUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-oai-gray-500 underline-offset-2 transition-colors hover:text-oai-black hover:underline dark:text-oai-gray-400 dark:hover:text-white"
          >
            <BookOpen className="h-3 w-3" aria-hidden />
            {copy("settings.instance.guide")}
          </a>
        </div>
      ) : null}
      {applied ? (
        <p role="status" className="pt-3 text-xs text-oai-gray-500 dark:text-oai-gray-400">
          {copy("settings.instance.applied")}
        </p>
      ) : null}
      {error && !pendingSwitch ? (
        <p role="alert" className="pt-3 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : null}
      <ConfirmModal
        open={pendingRekey !== null}
        title={copy("settings.instance.confirm.title")}
        description={copy("settings.instance.confirm.description")}
        destructive
        busy={busy}
        confirmLabel={copy("settings.instance.confirm.confirm")}
        cancelLabel={copy("shared.action.cancel")}
        onConfirm={() => {
          const payload = pendingRekey;
          setPendingRekey(null);
          persist(payload);
        }}
        onCancel={() => setPendingRekey(null)}
      />
      <SwitchServerWizard
        open={pendingSwitch !== null}
        target={pendingSwitch ? pendingSwitch.target : null}
        account={{ label: serverLabel(selection, config), email: account.email || "", name: account.name || "" }}
        syncOn={syncOn}
        busy={busy}
        error={error}
        onCreate={createOnTarget}
        onSwitch={switchPending}
        onCancel={() => setPendingSwitch(null)}
      />
    </div>
  );
}
