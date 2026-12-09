import React from "react";
import { RefreshCw } from "lucide-react";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { Button } from "../../ui/components/Button.jsx";
import { Select } from "../../ui/components/Select.jsx";
import { SectionCard, SettingsRow, ToggleSwitch } from "./Controls.jsx";
import { WSL_INTERVAL_LABELS, WSL_PROBE_INTERVALS, useWslProbe } from "../../hooks/use-wsl-probe.js";

const KEY = "settings.local_data.wsl";

function formatCheckedAt(iso) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Intl.DateTimeFormat(undefined, {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(ms));
}

// What is said of one distro: its state when it was last listed, and its user
// — or why there is none yet.
function describeDistro(distro) {
  const parts = [];
  if (distro.state) parts.push(copy(`${KEY}.state.${distro.state}`));
  if (distro.user) parts.push(copy(`${KEY}.user`, { user: distro.user }));
  else if (distro.skipped) parts.push(copy(`${KEY}.user_pending`));
  else if (distro.state) parts.push(copy(`${KEY}.user_unknown`));
  return parts.join(" · ");
}

// The data sources inside WSL (Windows): whether they are looked in at all,
// how often the list of distros is confirmed again, and when that was last done.
export function WslSourcesCard() {
  const { loading, state, busy, error, refresh, configure } = useWslProbe();
  // Nothing to show: not the local server, or a machine without WSL.
  if (loading || !state) return null;
  // An environment variable, not this switch, decides: say so and show the rest read-only.
  const locked = Boolean(state.mode) || busy;
  const intervalOptions = WSL_PROBE_INTERVALS.map((hours) => ({
    value: String(hours),
    label: copy(`${KEY}.interval.${WSL_INTERVAL_LABELS[String(hours)]}`),
  }));
  return (
    <SectionCard title={copy(`${KEY}.title`)} subtitle={copy(`${KEY}.scope`)}>
      {state.mode && (
        <p className="py-3 text-sm text-oai-gray-500 dark:text-oai-gray-400">{copy(`${KEY}.env_mode`)}</p>
      )}
      <SettingsRow
        label={copy(`${KEY}.enable`)}
        control={
          <ToggleSwitch
            checked={state.enabled}
            disabled={locked}
            ariaLabel={copy(`${KEY}.enable`)}
            onChange={() => configure({ enabled: !state.enabled })}
          />
        }
      />
      <SettingsRow
        label={copy(`${KEY}.interval`)}
        hint={copy(`${KEY}.interval_hint`)}
        control={
          <Select
            ariaLabel={copy(`${KEY}.interval`)}
            value={String(state.intervalHours)}
            options={intervalOptions}
            disabled={locked}
            onValueChange={(next) => configure({ probeIntervalHours: Number(next) })}
          />
        }
      />
      <SettingsRow
        label={state.probedAt
          ? copy(`${KEY}.checked_at`, { time: formatCheckedAt(state.probedAt) })
          : copy(`${KEY}.never_checked`)}
        hint={copy(`${KEY}.check_hint`)}
        control={
          <Button
            variant="secondary"
            size="sm"
            className="gap-1.5"
            disabled={!state.enabled || busy}
            onClick={() => void refresh()}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", state.refreshing && "animate-spin")} aria-hidden />
            <span>{state.refreshing ? copy(`${KEY}.checking`) : copy(`${KEY}.check_now`)}</span>
          </Button>
        }
      />
      {state.distros.length === 0 ? (
        <p className="py-3 text-sm text-oai-gray-500 dark:text-oai-gray-400">{copy(`${KEY}.empty`)}</p>
      ) : (
        <ul className="py-1">
          {state.distros.map((distro) => (
            <li key={distro.name} className="flex items-center justify-between gap-4 py-2.5 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate text-oai-gray-900 dark:text-oai-gray-200">{distro.name}</span>
                {distro.isDefault && (
                  <span className="shrink-0 rounded bg-oai-gray-100 px-1.5 py-0.5 text-xs text-oai-gray-500 dark:bg-oai-gray-800 dark:text-oai-gray-400">
                    {copy(`${KEY}.default_tag`)}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-xs text-oai-gray-500 dark:text-oai-gray-400">{describeDistro(distro)}</span>
            </li>
          ))}
        </ul>
      )}
      {state.error && (
        <p role="status" className="py-3 text-sm text-amber-700 dark:text-amber-400">
          {copy(`${KEY}.error`, { error: state.error })}
        </p>
      )}
      {error && (
        <p role="alert" className="py-3 text-sm text-red-600 dark:text-red-400">{error}</p>
      )}
    </SectionCard>
  );
}
