import React, { useEffect, useRef, useState } from "react";
import { BookOpen, Loader2, Server } from "lucide-react";
import { copy, getCopyLocale } from "../../lib/copy";
import { resetInsforgeClientForInstanceChange } from "../../lib/insforge-config";
import { SegmentedControl } from "../../ui/components/SegmentedControl.jsx";
import { SETTINGS_INPUT_CLASS } from "./Controls.jsx";
import { Button } from "../../ui/components/Button.jsx";
import { ConfirmModal } from "../../ui/components/ConfirmModal.jsx";

const OFFICIAL = "official";
const CUSTOM = "custom";

const ERROR_COPY_KEYS = {
  invalid_instance_url: "settings.instance.error.url",
  instance_anon_key_required: "settings.instance.error.keyRequired",
  invalid_instance_anon_key: "settings.instance.error.keyInvalid",
};

const SELF_HOSTING_GUIDE = {
  chinese: "https://github.com/LceAn/TokenTracker/blob/main/server/README.md",
  default: "https://github.com/LceAn/TokenTracker/blob/main/server/README.en.md",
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

// Which of the choices the current server is: the official cloud, one of the
// instances this fork runs, or somebody's own deployment. A preset the page
// was not told about counts as the last one, so it still gets a tab.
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
 * cloud the client talks to. Three choices — the official cloud, an instance
 * this fork runs, or a self-hosted deployment whose address the user enters.
 * `instance` is the value of useInstanceSettings(), shared with the card.
 */
export function InstancePicker({ instance, signedIn = false }) {
  const { available, loading, config, save, test } = instance;
  const [baseUrl, setBaseUrl] = useState("");
  const [anonKey, setAnonKey] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [applied, setApplied] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [pendingSwitch, setPendingSwitch] = useState(null);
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
    if (!available || !config.baseUrl) return undefined;
    let active = true;
    setHealth(null);
    test(config.baseUrl)
      .then((result) => {
        if (active) setHealth(result.reachable ? "reachable" : "unreachable");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [available, config.baseUrl, test]);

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

  const persist = async (payload) => {
    setBusy(true);
    setError(null);
    setTestResult(null);
    try {
      await save(payload);
      setApplied(true);
      // Drop the SDK session for the old instance, then reload so the
      // freshly injected runtime config (new baseUrl + anon key) takes over.
      resetInsforgeClientForInstanceChange();
      window.setTimeout(() => window.location.reload(), 600);
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  };

  // Trailing-slash-equivalent addresses are the same server server-side
  // (normalizeInstanceBaseUrl strips them), so compare normalized values.
  const sameServer = (a, b) =>
    String(a || "").trim().replace(/\/+$/, "") === String(b || "").trim().replace(/\/+$/, "");

  // Switching servers — or changing the anon key on the current one — drops
  // the signed-in session: every server keeps its own accounts, and a new key
  // invalidates the session material. Confirm before either save; anything
  // else applies immediately.
  const request = (payload) => {
    if (
      signedIn &&
      (!sameServer(payload.baseUrl, config.baseUrl) || payload.anonKey)
    ) {
      setPendingSwitch(payload);
      return;
    }
    persist(payload);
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
    { id: OFFICIAL, label: copy("settings.instance.official") },
    ...presets.map((entry) => ({ id: entry.id, label: copy("settings.instance.option.hosted") })),
    {
      id: CUSTOM,
      label: isCustom
        ? copy("settings.instance.option.customCurrent", { host: hostOf(config.baseUrl) })
        : copy("settings.instance.option.custom"),
    },
  ];

  return (
    <div className="pb-3">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <span className="text-sm font-medium text-oai-gray-700 dark:text-oai-gray-300">
          {copy("settings.instance.title")}
        </span>
        <SegmentedControl
          ariaLabel={copy("settings.instance.title")}
          value={selection}
          onChange={choose}
          disabled={busy || applied}
          options={options}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
        {config.configurationError ? (
          <span className="text-red-600 dark:text-red-400">{copy("settings.instance.error.invalidConfig")}</span>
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
                : testResult.error === "certificate"
                  ? copy("settings.instance.test.certificate")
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
      {error ? (
        <p role="alert" className="pt-3 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : null}
      <ConfirmModal
        open={pendingSwitch !== null}
        title={copy("settings.instance.confirm.title")}
        description={copy("settings.instance.confirm.description")}
        destructive
        busy={busy}
        confirmLabel={copy("settings.instance.confirm.confirm")}
        cancelLabel={copy("shared.action.cancel")}
        onConfirm={() => {
          const payload = pendingSwitch;
          setPendingSwitch(null);
          persist(payload);
        }}
        onCancel={() => setPendingSwitch(null)}
      />
    </div>
  );
}
