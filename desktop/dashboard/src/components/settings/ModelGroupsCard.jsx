import React, { useId, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { useLoginModal } from "../../contexts/LoginModalContext.jsx";
import { copy } from "../../lib/copy";
import { formatTokenCount } from "../../lib/token-format";
import { Button } from "../../ui/components/Button.jsx";
import { PriceSettingsStatus, SectionCard, SETTINGS_INPUT_CLASS } from "./Controls.jsx";
import { SettingsFilter } from "./SettingsFilter.jsx";
import { useModelGroups } from "../../hooks/use-model-groups.js";
import { useRecordedModels } from "../../hooks/use-recorded-models.js";

// The models the user merged into one row: a canonical name and the other
// spellings of the same model (a vendor prefix, a dated suffix, another
// tool's name for it). The dashboard lists one row for the group; clicking it
// unfolds the spellings.
//
// A group is added the usual way: tick the models that are the same model
// among the ones the usage has recorded, then pick which of them is the name
// shown. A spelling no usage has recorded yet (a model about to arrive, or a
// name the tools have not used) can still be typed in by hand. Every save
// sends the whole list, which replaces the saved one.

const ID_INPUT = { type: "text", autoComplete: "off", spellCheck: false, maxLength: 200 };

function splitMembers(text) {
  return text.split(/[\n,]+/).map((m) => m.trim()).filter(Boolean);
}

// A spelling that is in a group already: nothing the page can put in another.
function holds(list, value) {
  const key = value.toLowerCase();
  return list.some((item) => item.toLowerCase() === key);
}

function takenKeys(groups) {
  return new Set(groups.flatMap((group) => [group.name.toLowerCase(), ...group.members.map((m) => m.toLowerCase())]));
}

// What is wrong with the group the form is about to send, in words, or null
// when it can go. The server checks the same things; this spares the round trip.
function formError(name, members, groups, { manual = false } = {}) {
  if (manual) {
    const nameTrimmed = name.trim();
    if (!nameTrimmed) return copy("settings.model_groups.error.name");
    if (!members.length) return copy("settings.model_groups.error.members");
    const key = nameTrimmed.toLowerCase();
    if (members.every((member) => member.toLowerCase() === key)) return copy("settings.model_groups.error.members");
    const taken = takenKeys(groups);
    if (taken.has(key)) return copy("settings.model_groups.error.used");
    for (const member of members) {
      if (member.toLowerCase() === key) continue;
      if (taken.has(member.toLowerCase())) return copy("settings.model_groups.error.used_member", { model: member });
    }
    return null;
  }
  if (members.length < 2) return copy("settings.model_groups.error.pick");
  if (!name) return copy("settings.model_groups.error.choose");
  return null;
}

// Why the server refused, in words. Its codes for what the form already
// says get the same sentences; anything else is a save that did not happen.
function serverErrorMessage(error) {
  if (!error) return null;
  if (error.code === "duplicate_model") return copy("settings.model_groups.error.server_duplicate", { model: error.model || "" });
  if (error.code === "member") return copy("settings.model_groups.error.members");
  if (error.code === "name") return copy("settings.model_groups.error.name");
  if (error.code === "unauthorized") return copy("settings.model_groups.error.sign_in");
  return copy("settings.model_groups.error.save");
}

// How a choice of picked models is turned into a group: the name is the one
// picked as shown, the rest are the group's other spellings. The name is not
// its own member. A spelling a group already holds is not picked again (the
// picker leaves it out), so nothing here has to check that.
function groupFromPicked(picked, mainName) {
  const name = mainName || "";
  const members = picked.filter((value) => value.toLowerCase() !== name.toLowerCase());
  return { name, members };
}

export function ModelGroupsCard({ active = true, onRetry }) {
  const { loading, loaded, busy, error, saved, where, signedIn, add, remove, removeMember } = useModelGroups({ active });
  const recorded = useRecordedModels({ active, enabled: Boolean(loaded) });
  const { openLoginModal } = useLoginModal();
  const [manual, setManual] = useState(false);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState([]);
  const [mainName, setMainName] = useState("");
  const [nameText, setNameText] = useState("");
  const [membersText, setMembersText] = useState("");
  const [rejected, setRejected] = useState(null);
  const search = useRef(null);
  const mainId = useId();
  const nameId = useId();
  const membersId = useId();

  const groups = loaded?.groups || [];
  const taken = useMemo(() => takenKeys(groups), [groups]);
  // The recorded models the picker offers: those no group holds yet, those
  // ticked always among them, filtered by the search.
  const offered = useMemo(() => {
    const all = recorded.models || [];
    const needle = query.trim().toLowerCase();
    const pickedKeys = new Set(picked.map((value) => value.toLowerCase()));
    return all.filter((model) => {
      const key = model.name.toLowerCase();
      if (taken.has(key) && !pickedKeys.has(key)) return false;
      return !needle || key.includes(needle);
    });
  }, [recorded.models, taken, picked, query]);

  // Nothing to show: signed out on a site with no local server, or an
  // instance whose build does not carry the function yet.
  if (loading) return active ? <PriceSettingsStatus loading /> : null;
  if (!loaded) {
    if (where === null && !signedIn) {
      return (
        <SectionCard title={copy("settings.model_groups.title")} subtitle={copy("settings.model_groups.subtitle")}>
          <div className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <p className="text-sm text-oai-gray-500 dark:text-oai-gray-400">
              {copy("settings.model_groups.sign_in_hint")}
            </p>
            <Button variant="primary" size="sm" glass={false} type="button" onClick={() => openLoginModal()}>
              {copy("settings.account.signIn")}
            </Button>
          </div>
        </SectionCard>
      );
    }
    return active ? <PriceSettingsStatus onRetry={onRetry} /> : null;
  }

  const fileError = !loaded.fileError ? null
    : Number.isInteger(loaded.fileErrorIndex)
      ? copy("settings.model_groups.file_error_group", { n: loaded.fileErrorIndex + 1 })
      : copy("settings.model_groups.file_error");
  const problem = rejected || serverErrorMessage(error);
  const whereNote = where === "account" ? copy("settings.model_groups.sync.account") : where === "local" ? copy("settings.model_groups.sync.local") : null;

  function togglePicked(value) {
    setRejected(null);
    const key = value.toLowerCase();
    if (holds(picked, value)) {
      setPicked(picked.filter((item) => item.toLowerCase() !== key));
      if (mainName.toLowerCase() === key) setMainName("");
    } else {
      setPicked([...picked, value]);
    }
  }

  function clearSelection() {
    setRejected(null);
    setPicked([]);
    setMainName("");
    search.current?.focus();
  }

  async function submitPicked(event) {
    event.preventDefault();
    const wrong = formError(mainName, picked, groups);
    if (wrong) {
      setRejected(wrong);
      return;
    }
    const group = groupFromPicked(picked, mainName);
    if (await add(group)) {
      setQuery("");
      clearSelection();
    }
  }

  async function submitManual(event) {
    event.preventDefault();
    const members = splitMembers(membersText);
    const wrong = formError(nameText, members, groups, { manual: true });
    if (wrong) {
      setRejected(wrong);
      return;
    }
    const nameKey = nameText.trim().toLowerCase();
    // The name again among the spellings is dropped: it is not a member.
    const kept = members.filter((m) => m.toLowerCase() !== nameKey);
    if (await add({ name: nameText.trim(), members: kept })) {
      const merged = [nameText.trim(), ...kept];
      setPicked(picked.filter((value) => !holds(merged, value)));
      if (holds(merged, mainName)) setMainName("");
      setNameText("");
      setMembersText("");
    }
  }

  const recordedModels = recorded.models || [];
  const hasRecorded = recordedModels.length > 0;
  const hasPicked = picked.length > 0;
  const enoughPicked = picked.length >= 2;
  const pickSubmitLabel = copy("settings.model_groups.pick.submit", { count: picked.length });

  return (
    <SectionCard
      title={copy("settings.model_groups.title")}
      subtitle={copy("settings.model_groups.subtitle")}
      action={whereNote ? (
        <span className="rounded-full border border-oai-gray-200 px-2 py-0.5 text-[11px] text-oai-gray-500 dark:border-oai-gray-700 dark:text-oai-gray-400">
          {whereNote}
        </span>
      ) : null}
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

      <form onSubmit={(event) => void submitPicked(event)} className="space-y-3 py-3">
        <fieldset disabled={busy || !hasRecorded} className="space-y-3">
          <legend className="text-xs font-medium text-oai-gray-600 dark:text-oai-gray-300">
            {copy("settings.model_groups.pick.title")}
          </legend>
          {!hasRecorded ? (
            <p className="text-xs text-oai-gray-500 dark:text-oai-gray-400">
              {recorded.loading ? copy("settings.model_groups.pick.loading") : copy("settings.model_groups.pick.none")}
            </p>
          ) : (
            <>
              <SettingsFilter
                inputRef={search}
                label={copy("settings.model_groups.pick.search")}
                value={query}
                onChange={setQuery}
              />
              <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-2 text-xs">
                <span role="status">
                  {copy("settings.model_groups.pick.summary", { matches: offered.length, count: picked.length })}
                </span>
                {hasPicked && (
                  <button type="button" className="min-h-8 px-1 hover:underline" onClick={clearSelection}>
                    {copy("settings.model_groups.pick.clear")}
                  </button>
                )}
              </div>
              <ul className="max-h-56 divide-y divide-oai-gray-100 overflow-y-auto rounded-lg border border-oai-gray-200 dark:divide-oai-gray-800 dark:border-oai-gray-800">
                {offered.length === 0 ? (
                  <li className="px-3 py-2 text-xs text-oai-gray-500 dark:text-oai-gray-400">
                    {copy("settings.model_groups.pick.no_match")}
                  </li>
                ) : offered.map((model) => {
                  const isPicked = holds(picked, model.name);
                  const row = (
                    <li key={model.name}>
                      <label className="tt-settings-model-option flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-xs hover:bg-oai-gray-50 dark:hover:bg-oai-gray-800/60">
                        <input
                          type="checkbox"
                          checked={isPicked}
                          onChange={() => togglePicked(model.name)}
                          className="h-3.5 w-3.5 shrink-0 accent-oai-brand-500"
                        />
                        <span className="min-w-0 flex-1 break-all font-mono text-[11px] text-oai-black dark:text-white">{model.name}</span>
                        <span className="shrink-0 tabular-nums text-[11px] text-oai-gray-500 dark:text-oai-gray-400">
                          {copy("settings.model_groups.pick.tokens", { value: formatTokenCount(model.tokens) })}
                        </span>
                      </label>
                    </li>
                  );
                  return row;
                })}
              </ul>
              {hasPicked ? (
                <fieldset className="space-y-1.5">
                  <legend className="text-xs text-oai-gray-600 dark:text-oai-gray-300">
                    {copy("settings.model_groups.pick.choose_main")}
                  </legend>
                  <div className="space-y-1">
                    {picked.map((value) => {
                      const checked = mainName.toLowerCase() === value.toLowerCase();
                      const tone = checked ? "border-oai-brand-500 bg-oai-brand-50/50 dark:bg-oai-brand-950/30" : "border-oai-gray-200 dark:border-oai-gray-700";
                      return (
                        <div key={value} className={`flex items-center gap-1 rounded-lg border pr-1 text-xs ${tone}`}>
                          <label className="tt-settings-model-option flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-2.5 py-1.5">
                            <input
                              type="radio"
                              name={mainId}
                              checked={checked}
                              onChange={() => { setRejected(null); setMainName(value); }}
                              className="h-3.5 w-3.5 shrink-0 accent-oai-brand-500"
                            />
                            <span className="min-w-0 flex-1 break-all font-mono text-[11px] text-oai-black dark:text-white">{value}</span>
                            {checked ? (
                              <span className="shrink-0 text-[11px] text-oai-brand-600 dark:text-oai-brand-400">
                                {copy("settings.model_groups.pick.main_badge")}
                              </span>
                            ) : null}
                          </label>
                          <button
                            type="button"
                            className="tt-settings-unpick"
                            aria-label={copy("settings.model_groups.pick.unselect", { model: value })}
                            onClick={() => { togglePicked(value); search.current?.focus(); }}
                          >
                            <X size={14} aria-hidden />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-oai-gray-500 dark:text-oai-gray-400">
                    {copy("settings.model_groups.pick.choose_hint")}
                  </p>
                </fieldset>
              ) : null}
              <p className="text-xs text-oai-gray-500 dark:text-oai-gray-400">
                {copy("settings.model_groups.pick.hint")}
              </p>
              {enoughPicked ? (
                <Button size="sm" type="submit">{pickSubmitLabel}</Button>
              ) : (
                <p className="text-xs font-medium">{copy("settings.model_groups.error.pick")}</p>
              )}
            </>
          )}
        </fieldset>
      </form>

      <div className="py-2">
        <button
          type="button"
          aria-expanded={manual}
          onClick={() => { setRejected(null); setManual((value) => !value); }}
          className="cursor-pointer text-xs font-medium text-oai-gray-600 underline-offset-2 hover:underline dark:text-oai-gray-300"
        >
          {manual ? copy("settings.model_groups.manual.hide") : copy("settings.model_groups.manual.toggle")}
        </button>
      </div>

      {manual && (
        <form onSubmit={(event) => void submitManual(event)} className="space-y-3 pb-3">
          <fieldset disabled={busy} className="space-y-3">
            <legend className="sr-only">{copy("settings.model_groups.form.title")}</legend>
            <label htmlFor={nameId} className="block min-w-0 space-y-1 text-xs text-oai-gray-600 dark:text-oai-gray-300">
              <span>{copy("settings.model_groups.form.name")}</span>
              <input
                {...ID_INPUT}
                id={nameId}
                className={`${SETTINGS_INPUT_CLASS} h-10`}
                value={nameText}
                placeholder={copy("settings.model_groups.form.name_placeholder")}
                onChange={(event) => { setRejected(null); setNameText(event.target.value); }}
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
            <Button size="sm" type="submit">{copy("settings.model_groups.form.submit")}</Button>
          </fieldset>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-3 pb-3">
        {saved && (
          <span role="status" className="text-xs text-oai-gray-500 dark:text-oai-gray-400">
            {copy("limits.customCredits.saved")}
          </span>
        )}
        {problem && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">{problem}</p>
        )}
      </div>
    </SectionCard>
  );
}
