import { GlassTextField } from "../../ui/components/GlassControls.jsx";
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { copy } from "../../lib/copy";
import { Select } from "../../ui/components";
import { Button } from "../../ui/components/Button.jsx";
import { SectionCard, SegmentedControl, SettingsRow, SETTINGS_INPUT_CLASS } from "./Controls.jsx";

const MODE_OPTIONS = () => [
  { value: "system", label: copy("settings.network.mode.system") },
  { value: "manual", label: copy("settings.network.mode.manual") },
  { value: "off", label: copy("settings.network.mode.off") },
];

const PROTOCOL_OPTIONS = () => [
  { value: "http", label: copy("settings.network.protocol.http") },
  { value: "https", label: copy("settings.network.protocol.https") },
  { value: "socks5", label: copy("settings.network.protocol.socks5") },
];

function validateManualDraft(draft) {
  const errors = {};
  const host = String(draft.host || "").trim();
  if (!host || /[\/@?#\\\s]/.test(host)) {
    errors.host = copy("settings.network.error.host");
  }
  const portRaw = String(draft.port ?? "").trim();
  const port = Number(portRaw);
  if (!portRaw || !/^\d+$/.test(portRaw) || !Number.isInteger(port) || port < 1 || port > 65535) {
    errors.port = copy("settings.network.error.port");
  }
  return errors;
}

export function NetworkSection({ proxySettings }) {
  const { config, save, testConnection } = proxySettings;
  const { mode, protocol, host, port } = config;
  const initial = useMemo(() => ({
    mode,
    protocol: protocol || "http",
    host: host || "",
    port: port ? String(port) : "",
  }), [mode, protocol, host, port]);
  const [draft, setDraft] = useState(initial);
  const form = useRef(null);
  const hostError = useId();
  const portError = useId();
  const request = useRef(0);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveState, setSaveState] = useState("");
  const [saveError, setSaveError] = useState(null);
  const [testing, setTesting] = useState(false);
  const [testState, setTestState] = useState(null);

  useEffect(() => {
    setDraft(initial);
    setErrors({});
    setTesting(false);
    setTestState(null);
    return () => { request.current++; };
  }, [initial]);

  const effectiveHint = useMemo(() => {
    if (config.effective === "manual") return copy("settings.network.effective.manual");
    if (config.effective === "env") return copy("settings.network.effective.env");
    if (config.effective === "system") return copy("settings.network.effective.system");
    if (config.effective === "blocked") return copy("settings.network.effective.blocked");
    return copy("settings.network.effective.none");
  }, [config.effective]);

  const manual = draft.mode === "manual";
  const isDirty = draft.mode !== initial.mode || (manual && (
    draft.protocol !== initial.protocol || draft.host !== initial.host || draft.port !== initial.port
  ));

  function updateDraft(patch, reset = false) {
    if (saving) return;
    request.current++;
    setDraft((prev) => ({ ...prev, ...patch }));
    setErrors((current) => {
      if (reset || "mode" in patch) return {};
      const next = { ...current };
      for (const field of Object.keys(patch)) delete next[field];
      return next;
    });
    setSaveState("");
    setSaveError(null);
    setTesting(false);
    setTestState(null);
  }

  function validate() {
    if (!manual) return true;
    const next = validateManualDraft(draft);
    setErrors(next);
    const [first] = Object.keys(next);
    if (!first) return true;
    form.current?.elements.namedItem(first)?.focus();
    return false;
  }

  async function handleSave(event) {
    event.preventDefault();
    if (saving || testing || (!manual && !isDirty) || !validate()) return;
    setSaving(true);
    setSaveState("");
    setSaveError(null);
    try {
      await save(draft);
      setSaveState("saved");
    } catch (error) {
      setSaveState("error");
      setSaveError(error);
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    if (!manual || saving || testing || !validate()) return;
    // A response only describes the draft it was sent for. Edits, reset,
    // leaving manual mode and newer requests all invalidate it.
    const id = ++request.current;
    setTesting(true);
    setTestState(null);
    try {
      const result = await testConnection(draft);
      if (id === request.current) setTestState(result);
    } catch (error) {
      if (id === request.current) setTestState({ ok: false, error: error?.message || String(error) });
    } finally {
      if (id === request.current) setTesting(false);
    }
  }

  const changes = isDirty && !saving ? (
    <span role="status" className="tt-network-unsaved">{copy("settings.network.unsaved")}</span>
  ) : null;

  return (
    <SectionCard title={copy("settings.section.network")} subtitle={effectiveHint} action={changes}>
      {config.applyError ? (
        <p role="alert" className="mb-3 text-xs text-red-600 dark:text-red-400">
          {copy("settings.network.apply_error", { error: config.applyError })}
        </p>
      ) : null}
      <form ref={form} onSubmit={handleSave} className="tt-settings-proxy">
        <SettingsRow
          label={copy("settings.network.mode.label")}
          hint={copy("settings.network.mode.hint")}
          control={
            <SegmentedControl
              ariaLabel={copy("settings.network.mode.label")}
              options={MODE_OPTIONS()}
              value={draft.mode}
              disabled={saving}
              onChange={(mode) => updateDraft({ mode })}
            />
          }
        />
        {manual && (
          <>
            <SettingsRow
              label={copy("settings.network.protocol.label")}
              control={
                <Select
                  value={draft.protocol}
                  disabled={saving}
                  onValueChange={(protocol) => updateDraft({ protocol })}
                  options={PROTOCOL_OPTIONS()}
                  ariaLabel={copy("settings.network.protocol.label")}
                  className="px-2.5 py-1.5 text-xs font-medium"
                />
              }
            />
            <SettingsRow
              label={copy("settings.network.host.label")}
              hint={errors.host && <span id={hostError}>{errors.host}</span>}
              control={
                <GlassTextField
                  type="text"
                  name="host"
                  value={draft.host}
                  disabled={saving}
                  onValueChange={(value) => updateDraft({ host: value })}
                  placeholder={copy("settings.network.host.placeholder")}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={errors.host ? true : undefined}
                  aria-describedby={errors.host ? hostError : undefined}
                  aria-label={copy("settings.network.host.label")}
                  className={SETTINGS_INPUT_CLASS}
                />
              }
            />
            <SettingsRow
              label={copy("settings.network.port.label")}
              hint={errors.port && <span id={portError}>{errors.port}</span>}
              control={
                <GlassTextField
                  type="text"
                  name="port"
                  inputMode="numeric"
                  value={draft.port}
                  disabled={saving}
                  onValueChange={(value) => updateDraft({ port: value })}
                  placeholder={copy("settings.network.port.placeholder")}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={errors.port ? true : undefined}
                  aria-describedby={errors.port ? portError : undefined}
                  aria-label={copy("settings.network.port.label")}
                  className={SETTINGS_INPUT_CLASS}
                />
              }
            />
          </>
        )}
        {(manual || isDirty || saving) && (
          <div className="flex flex-wrap items-center justify-end gap-2 py-3">
            {isDirty && (
              <Button type="button" variant="ghost" size="sm" disabled={saving}
                onClick={() => updateDraft(initial, true)}>
                {copy("settings.network.discard")}
              </Button>
            )}
            {manual && (
              <span data-settings-label={copy("settings.network.test")}>
                <Button type="button" variant="secondary" size="sm" className="gap-1.5"
                  onClick={handleTest} disabled={testing || saving}>
                  {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                  {testing ? copy("settings.network.test.testing") : copy("settings.network.test")}
                </Button>
              </span>
            )}
            <Button type="submit" variant="primary" size="sm" disabled={saving || testing} className="gap-1.5">
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
              {saving ? copy("settings.network.saving") : copy("settings.network.save")}
            </Button>
          </div>
        )}
        {testState && (
          <p role="status" className="py-2 text-xs" data-connected={testState.ok}>
            {testState.ok
              ? testState.status == null
                ? copy("settings.network.test.connected")
                : copy("settings.network.test.ok", { status: String(testState.status) })
              : copy("settings.network.test.fail", { error: testState.error || "" })}
          </p>
        )}
      </form>
      {saveState === "saved" ? (
        <p role="status" className="py-2 text-xs text-emerald-600 dark:text-emerald-400">
          {copy("settings.network.saved")}
        </p>
      ) : null}
      {saveState === "error" ? (
        <p role="alert" className="py-2 text-xs text-red-600 dark:text-red-400">
          {saveError?.unprotected
            ? copy("settings.network.save_error_unprotected", {
                error: saveError?.message || String(saveError || ""),
              })
            : copy("settings.network.save_error", {
                error: saveError?.message || String(saveError || ""),
              })}
        </p>
      ) : null}
    </SectionCard>
  );
}
