import React, { useId, useState } from "react";
import { copy } from "../../lib/copy";
import { Button } from "../../ui/components/Button.jsx";
import { SectionCard, SETTINGS_INPUT_CLASS } from "./Controls.jsx";
import { useModelGroups } from "../../hooks/use-model-groups.js";

// The models the user merged into one row: a canonical name and the other
// spellings of the same model (a vendor prefix, a dated suffix, another
// tool's name for it). The dashboard lists one row for the group; clicking it
// unfolds the spellings. Every save sends the whole list, which replaces the
// saved one.

const ID_INPUT = { type: "text", autoComplete: "off", spellCheck: false, maxLength: 200 };

// What is wrong with the group the form is about to send, in words, or null
// when it can go. The server checks the same things; this spares the round trip.
function formError(name, membersText, groups) {
  const nameTrimmed = name.trim();
  if (!nameTrimmed) return copy("settings.model_groups.error.name");
  const members = membersText.split(/[\n,]+/).map((m) => m.trim()).filter(Boolean);
  if (!members.length) return copy("settings.model_groups.error.members");
  const key = nameTrimmed.toLowerCase();
  const isName = (value) => value.toLowerCase() === key;
  // The name itself listed as a spelling is not another spelling: a group of
  // one would only rename the row.
  if (members.every(isName)) return copy("settings.model_groups.error.members");
  const taken = new Set(groups.flatMap((group) => [group.name.toLowerCase(), ...group.members.map((m) => m.toLowerCase())]));
  if (taken.has(key)) return copy("settings.model_groups.error.used");
  for (const member of members) {
    if (isName(member)) continue;
    if (taken.has(member.toLowerCase())) return copy("settings.model_groups.error.used_member", { model: member });
  }
  return null;
}

// Why the server refused, in words. Its codes for what the form already
// says get the same sentences; anything else is a save that did not happen.
function serverErrorMessage(error) {
  if (!error) return null;
  if (error.code === "duplicate_model") return copy("settings.model_groups.error.server_duplicate", { model: error.model || "" });
  if (error.code === "member") return copy("settings.model_groups.error.members");
  if (error.code === "name") return copy("settings.model_groups.error.name");
  return copy("settings.model_groups.error.save");
}

export function ModelGroupsCard({ active = true }) {
  const { loading, loaded, busy, error, saved, add, remove, removeMember } = useModelGroups({ active });
  const [name, setName] = useState("");
  const [membersText, setMembersText] = useState("");
  const [rejected, setRejected] = useState(null);
  const nameId = useId();
  const membersId = useId();

  // Nothing to show: not the local server, or one that does not know the route.
  if (loading || !loaded) return null;

  const groups = loaded.groups;
  const fileError = !loaded.fileError ? null
    : Number.isInteger(loaded.fileErrorIndex)
      ? copy("settings.model_groups.file_error_group", { n: loaded.fileErrorIndex + 1 })
      : copy("settings.model_groups.file_error");
  const problem = rejected || serverErrorMessage(error);

  async function submit(event) {
    event.preventDefault();
    const wrong = formError(name, membersText, groups);
    if (wrong) {
      setRejected(wrong);
      return;
    }
    const members = membersText.split(/[\n,]+/).map((m) => m.trim()).filter(Boolean);
    const nameKey = name.trim().toLowerCase();
    // The name again among the spellings is dropped: it is not a member.
    const kept = members.filter((m) => m.toLowerCase() !== nameKey);
    if (await add({ name: name.trim(), members: kept })) {
      setName("");
      setMembersText("");
    }
  }

  return (
    <SectionCard
      title={copy("settings.model_groups.title")}
      subtitle={copy("settings.model_groups.subtitle")}
    >
      {fileError && (
        <p role="status" className="py-3 text-sm text-amber-700 dark:text-amber-400">{fileError}</p>
      )}
      {groups.length === 0 ? (
        <p className="py-3 text-sm text-oai-gray-500 dark:text-oai-gray-400">
          {copy("settings.model_groups.empty")}
        </p>
      ) : (
        <ul className="py-1">
          {groups.map((group) => (
            <li key={group.name} className="flex items-start justify-between gap-3 py-2.5">
              <div className="min-w-0 flex-1 text-sm">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="break-all font-mono text-xs text-oai-black dark:text-white">{group.name}</span>
                  <span className="text-xs text-oai-gray-500 dark:text-oai-gray-400">
                    {copy("settings.model_groups.members_count", { count: group.members.length })}
                  </span>
                </div>
                <ul className="mt-1 flex flex-wrap gap-1.5">
                  {group.members.map((member) => (
                    <li key={member} className="inline-flex items-center gap-1 rounded-full border border-oai-gray-200 py-0.5 pl-2 pr-0.5 text-xs text-oai-gray-600 dark:border-oai-gray-700 dark:text-oai-gray-300">
                      <span className="break-all font-mono text-[11px]">{member}</span>
                      <button
                        type="button"
                        disabled={busy}
                        className="cursor-pointer rounded-full px-1 text-oai-gray-400 hover:text-oai-gray-700 disabled:cursor-default dark:hover:text-oai-gray-100"
                        aria-label={copy("settings.model_groups.remove_member", { model: member })}
                        onClick={() => void removeMember(group, member)}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <Button
                variant="secondary"
                size="sm"
                type="button"
                className="shrink-0"
                disabled={busy}
                aria-label={copy("settings.model_groups.remove", { model: group.name })}
                onClick={() => void remove(group)}
              >
                {copy("skills.action.remove")}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={(event) => void submit(event)} className="space-y-3 pb-3">
        <fieldset disabled={busy} className="space-y-3">
          <legend className="sr-only">{copy("settings.model_groups.form.title")}</legend>
          <label htmlFor={nameId} className="block min-w-0 space-y-1 text-xs text-oai-gray-600 dark:text-oai-gray-300">
            <span>{copy("settings.model_groups.form.name")}</span>
            <input
              {...ID_INPUT}
              id={nameId}
              className={`${SETTINGS_INPUT_CLASS} h-10`}
              value={name}
              placeholder={copy("settings.model_groups.form.name_placeholder")}
              onChange={(event) => { setRejected(null); setName(event.target.value); }}
            />
          </label>
          <label htmlFor={membersId} className="block min-w-0 space-y-1 text-xs text-oai-gray-600 dark:text-oai-gray-300">
            <span>{copy("settings.model_groups.form.members")}</span>
            <textarea
              id={membersId}
              rows={3}
              className={`${SETTINGS_INPUT_CLASS} min-h-[4.5rem] py-2 font-mono text-xs`}
              value={membersText}
              placeholder={copy("settings.model_groups.form.members_placeholder")}
              onChange={(event) => { setRejected(null); setMembersText(event.target.value); }}
            />
          </label>
          <p className="text-xs text-oai-gray-500 dark:text-oai-gray-400">
            {copy("settings.model_groups.form.hint")}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" type="submit">{copy("settings.model_groups.form.submit")}</Button>
            {saved && (
              <span role="status" className="text-xs text-oai-gray-500 dark:text-oai-gray-400">
                {copy("limits.customCredits.saved")}
              </span>
            )}
            {problem && (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">{problem}</p>
            )}
          </div>
        </fieldset>
      </form>
    </SectionCard>
  );
}
