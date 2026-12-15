import React, { useEffect, useId, useMemo, useState } from "react";
import { Check, Loader2, RefreshCw } from "lucide-react";
import { copy } from "../../lib/copy";
import { clearCloudPromptIntent, recordCloudPromptIntent, readCloudPromptState } from "../../lib/cloud-prompt-policy.js";
import { isOfficialInsforgeInstance } from "../../lib/insforge-config";
import { CloudMembershipCard } from "../cloud/CloudMembershipCard.jsx";
import { BillingNotice } from "../cloud/CloudBillingParts.jsx";
import { CloudContextualPrompt } from "../cloud/CloudContextualPrompt.jsx";
import { SectionTabs } from "./SectionTabs.jsx";
import { ToggleSwitch } from "./Controls.jsx";
import { InstancePicker } from "./InstancePicker.jsx";
import { useInstanceSettings } from "../../hooks/use-instance-settings.js";
import { useSectionView } from "../../hooks/use-section-view.js";
import { useAccountProfileSettings } from "./useAccountProfileSettings.js";
import { rebuildCloudDeviceUsage } from "../../lib/cloud-sync";
import { ConfirmModal } from "../../ui/components/ConfirmModal.jsx";
import { Button } from "../../ui/components/Button.jsx";
import { Card } from "../../ui/components/Card.jsx";

export function CloudSection({ settings, active = true } = {}) {
  return settings ? <CloudSettingsSection settings={settings} active={active} /> : <StandaloneCloudSection active={active} />;
}

function StandaloneCloudSection({ active }) {
  const settings = useAccountProfileSettings();
  return <CloudSettingsSection settings={settings} active={active} />;
}

// Cloud is one of the pages of the Profile section, and has three pages of
// its own under that: which server to talk to, the account and its devices on
// it, and the tools that go with the account. The server page exists only
// where servers can be switched — the desktop app, which has the local service
// for it; served by a server itself, the page has none to switch to. The page
// opens on the account: the links into Cloud from the billing pages and the
// prompts all lead to what it shows.
//
// The pages are named in the address like any other, in the same `view=` as
// the section's own pages, so each of them can be linked to.
export const CLOUD_VIEW = "cloud";
const SERVER_VIEW = "cloud-server";
const TOOLS_VIEW = "cloud-tools";
/** Every page Cloud has, its own page first. */
export const CLOUD_VIEWS = [CLOUD_VIEW, SERVER_VIEW, TOOLS_VIEW];
const VIEWS_WITHOUT_SERVER = [CLOUD_VIEW, TOOLS_VIEW];
const VIEW_OPTIONS = [
  { id: SERVER_VIEW, label: "settings.cloud.view.server" },
  { id: CLOUD_VIEW, label: "settings.cloud.view.account" },
  { id: TOOLS_VIEW, label: "settings.cloud.view.tools" },
];
const VIEW_OPTIONS_WITHOUT_SERVER = VIEW_OPTIONS.slice(1);

/** Whether a view of the Profile section is one of Cloud's pages. */
export const isCloudView = (view) => CLOUD_VIEWS.includes(view);

function CloudSettingsSection({ settings, active }) {
  // One request for the whole section: the picker on the server page and the
  // membership status on the account page both read which cloud the client
  // talks to.
  const instance = useInstanceSettings();
  const hasServerPage = instance.available || instance.loading;
  const hosted = instance.available && Boolean(instance.config.preset);
  const { view, selectView } = useSectionView(hasServerPage ? CLOUD_VIEWS : VIEWS_WITHOUT_SERVER, { named: true });
  const tabs = (
    <SectionTabs
      ariaLabel="settings.cloud.view.label"
      options={hasServerPage ? VIEW_OPTIONS : VIEW_OPTIONS_WITHOUT_SERVER}
      value={view}
      onChange={selectView}
    />
  );
  // Built without JSX: the hardcode guard reads everything between a tag's
  // closing angle bracket and the next tag as page text.
  const instanceControl = instance.available
    ? React.createElement(InstancePicker, {
        instance,
        signedIn: settings.signedIn,
        account: { email: settings.email, name: settings.name.customDisplayName || settings.name.displayName },
        syncOn: Boolean(settings.cloudSyncOn),
      })
    : instance.loading ? React.createElement(InstancePicker, { instance }) : null;
  if (view === SERVER_VIEW) {
    return (
      <div className="space-y-4">
        {tabs}
        <Card className="tt-cloud-theme !rounded-lg" bodyClassName="!pt-4 !pb-1">
          {instanceControl}
        </Card>
      </div>
    );
  }
  // The card has an account page and a tools page; Cloud's own page is the
  // account's.
  const cardView = view === TOOLS_VIEW ? "tools" : "account";
  return (
    <div className="space-y-4">
      {tabs}
      <CloudMembershipCard showTitle={false} active={active} hosted={hosted} view={cardView}
        syncControl={settings.showLocalCloudSync ? <CloudSyncRow settings={settings} /> : null} />
    </div>
  );
}

export function CloudSyncRow({ settings }) {
  const hintId = useId();
  const prompt = readCloudPromptState(settings.userId);
  const officialCloud = isOfficialInsforgeInstance() && prompt.membership?.status !== "self_hosted" &&
    prompt.membership?.hosting_mode !== "self_hosted" && prompt.catalog?.policy?.hosting_mode !== "self_hosted";
  return (
    <>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span className="inline-flex min-w-0 items-center gap-3 text-sm font-medium">
          <RefreshCw size={16} className="shrink-0" aria-hidden />
          {copy("settings.account.cloudSync")}
        </span>
        <span className="inline-flex shrink-0 items-center gap-2">
          {settings.cloudSyncOn ? (
            <Button size="sm" variant="secondary" disabled={settings.cloudSyncPending}
              onClick={settings.handleCloudSyncRetry}>
              {copy("settings.account.cloudSyncNow")}
            </Button>
          ) : null}
          <span className="tt-cloud-theme tt-cloud-sync-control inline-flex" aria-busy={settings.cloudSyncPending || undefined}>
            <ToggleSwitch
              checked={settings.cloudSyncOn}
              disabled={settings.cloudSyncPending}
              onChange={() => {
                if (settings.cloudSyncOn) clearCloudPromptIntent(settings.userId);
                else recordCloudPromptIntent(settings.userId, "sync");
                return settings.handleCloudSyncToggle();
              }}
              ariaLabel={copy("settings.account.cloudSync")}
              ariaDescribedBy={hintId}
            />
          </span>
        </span>
      </div>
      <div id={hintId} className="pb-3 text-xs leading-relaxed text-oai-gray-600 dark:text-oai-gray-400 sm:pl-7">
        <p>{copy("settings.account.cloudSyncHint")}</p>
        <p>{officialCloud ? copy("settings.account.cloudQuotaHint") : copy("cloud.self_host.sync_hint")}</p>
      </div>
      {settings.cloudSyncOn && settings.cloudSyncPending ? (
        <p role="status" className="flex items-center gap-2 py-3 text-xs text-oai-gray-500 dark:text-oai-gray-400">
          <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden />{copy("settings.account.cloudSyncPending")}
        </p>
      ) : null}
      {settings.cloudSyncOn && settings.cloudSyncUploaded && !settings.cloudSyncPending ? (
        <p role="status" className="flex items-center gap-2 py-3 text-xs text-oai-gray-500 dark:text-oai-gray-400">
          <Check size={14} aria-hidden />{copy("settings.account.cloudSyncDone")}
        </p>
      ) : null}
      {settings.cloudSyncOn && settings.cloudSyncError && !settings.cloudSyncPending ? (
        <div className="tt-cloud-theme py-3">
          <BillingNotice role="alert" onRetry={settings.handleCloudSyncRetry}>{copy("settings.account.cloudSyncError")}</BillingNotice>
        </div>
      ) : null}
      <CloudContextualPrompt userId={settings.userId} panel="sync" localHost className="py-3"
        onContinueLocal={() => {
          clearCloudPromptIntent(settings.userId);
          if (settings.cloudSyncOn) settings.handleCloudSyncDisable();
        }} />
      {settings.cloudSyncOn && officialCloud ? <CloudRebuildControl settings={settings} /> : null}
    </>
  );
}

export function CloudRebuildControl({ settings }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const scope = useMemo(() => ({ active: true, busy: false }), [settings.userId, settings.getAccessToken]);
  useEffect(() => {
    scope.active = true;
    setOpen(false); setResult(null); setBusy(false);
    return () => { scope.active = false; };
  }, [scope]);
  const rebuild = async () => {
    if (!scope.active || scope.busy || !settings.cloudSyncOn) return;
    scope.busy = true; setBusy(true); setResult(null);
    try {
      const next = await rebuildCloudDeviceUsage(settings.getAccessToken);
      if (scope.active) { setResult(next.pending ? "pending" : "complete"); setOpen(false); }
    } catch (error) {
      if (scope.active) setResult(error.code === "cloud_usage_reset_sync_busy" ? "busy" : "error");
    } finally {
      scope.busy = false;
      if (scope.active) setBusy(false);
    }
  };
  return (
    <div className="border-t border-oai-gray-200 py-3 dark:border-oai-gray-800">
      <Button size="sm" variant="secondary" disabled={busy || settings.cloudSyncPending}
        onClick={() => { setResult(null); setOpen(true); }}>{copy("cloud.rebuild.action")}</Button>
      {result === "pending" || result === "complete" ? <p role="status" className="mt-2 text-xs text-oai-gray-500">
        {copy(result === "pending" ? "cloud.rebuild.pending" : "cloud.rebuild.complete")}
      </p> : null}
      <ConfirmModal open={open} title={copy("cloud.rebuild.title")} description={copy("cloud.rebuild.description")}
        destructive busy={busy} confirmLabel={copy("cloud.rebuild.action")} cancelLabel={copy("shared.action.cancel")}
        error={result === "error" ? copy("cloud.rebuild.error") : result === "busy" ? copy("cloud.rebuild.busy") : null}
        onConfirm={rebuild} onCancel={() => setOpen(false)} />
    </div>
  );
}
