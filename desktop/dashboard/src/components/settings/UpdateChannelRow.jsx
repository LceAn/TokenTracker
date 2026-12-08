import React, { useEffect, useState } from "react";
import { copy } from "../../lib/copy";
import { normalizeCustomRepo } from "../../lib/update-channel-repo";
import { SETTINGS_INPUT_CLASS, SettingsRow } from "./Controls.jsx";
import { Button } from "../../ui/components/Button.jsx";
import { Select } from "../../ui/components";

// The three channels the Windows app can follow: this fork, the official
// release, or a GitHub repository the user names.
export const UPDATE_CHANNELS = ["fork", "official", "custom"];

/**
 * Which releases the app follows. The fork and the official release switch at
 * once; the third choice is a GitHub repository the user names, and cannot be
 * followed until it has a name, so choosing it opens a form.
 *
 * `onChange(channelId, repo)` is called with the channel to follow; `repo` is
 * the repository as "owner/repo", for the custom channel only.
 */
export function UpdateChannelRow({ channel, repo, busy, onChange }) {
  const [editing, setEditing] = useState(channel === "custom");
  const [value, setValue] = useState(repo);
  const [problem, setProblem] = useState(null);

  // The app pushes the channel it actually follows: a choice it refused puts
  // the previous one back, and the form follows suit.
  useEffect(() => {
    setEditing(channel === "custom");
    setValue(repo);
    setProblem(null);
  }, [channel, repo]);

  const hint = channel === "custom"
    ? copy("settings.menubar.updateChannelHint.custom")
    : channel === "official"
      ? copy("settings.menubar.updateChannelHint.official")
      : copy("settings.menubar.updateChannelHint.fork");
  const options = [
    { value: "fork", label: copy("settings.menubar.updateChannel.fork") },
    { value: "official", label: copy("settings.menubar.updateChannel.official") },
    { value: "custom", label: copy("settings.menubar.updateChannel.custom") },
  ];

  const followRepository = () => {
    const result = normalizeCustomRepo(value);
    if (result.error) {
      setProblem(copy(`settings.menubar.updateChannel.custom.error.${result.error}`));
      return;
    }
    onChange("custom", result.repo);
  };

  return (
    <>
      <SettingsRow
        label={copy("settings.menubar.updateChannel")}
        hint={hint}
        control={
          <Select
            value={channel}
            onValueChange={(next) => {
              if (next === "custom") {
                setEditing(true);
                setProblem(null);
                return;
              }
              onChange(next);
            }}
            options={options}
            ariaLabel={copy("settings.menubar.updateChannel")}
            disabled={busy}
            className="px-3 py-1.5 text-xs font-medium"
          />
        }
      />
      {editing ? (
        <div className="flex flex-col gap-3 py-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-oai-gray-900 dark:text-oai-gray-200">
              {copy("settings.menubar.updateChannel.custom.repo")}
            </span>
            <input
              type="text"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setProblem(null);
              }}
              placeholder={copy("settings.menubar.updateChannel.custom.placeholder")}
              spellCheck={false}
              autoComplete="off"
              maxLength={500}
              disabled={busy}
              aria-invalid={Boolean(problem)}
              className={SETTINGS_INPUT_CLASS}
            />
          </label>
          <p className="text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
            {copy("settings.menubar.updateChannel.custom.help")}
          </p>
          <p
            role="note"
            className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
          >
            {copy("settings.menubar.updateChannel.custom.warning")}
          </p>
          <p className="text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
            {copy("settings.menubar.updateChannel.custom.manual")}
          </p>
          {problem ? (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">{problem}</p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="primary" disabled={busy || !value.trim()} onClick={followRepository}>
              {copy("settings.menubar.updateChannel.custom.apply")}
            </Button>
            {channel !== "custom" ? (
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                {copy("shared.action.cancel")}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
