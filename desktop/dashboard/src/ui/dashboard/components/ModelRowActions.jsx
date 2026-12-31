import React, { useMemo, useState } from "react";
import { Merge, Pencil } from "lucide-react";
import { copy } from "../../../lib/copy";
import { modelRowIdentities } from "../../../lib/model-breakdown";
import { useTokenFormat } from "../../../hooks/useTokenFormat.js";
import { Select } from "../../components/Select.jsx";
import "./model-row-actions.css";

const keyOf = name => name.trim().toLowerCase();

function readNames(storageKey) {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return new Map(data.filter(([id, value]) => typeof id === "string" && typeof value === "string"));
  } catch {
    return new Map();
  }
}

// Combine the entire saved groups, including spellings absent in this time
// range. An unrelated group, or the retained group's display name, must survive.
export function mergeModelRows(groups, source, target) {
  const joined = new Set([source.id, target.id]);
  const names = new Map();
  let name = target.name;
  for (const group of groups) {
    if (!joined.has(keyOf(group.name))) continue;
    if (keyOf(group.name) === target.id) name = group.name;
    for (const spelling of [group.name, ...group.members]) names.set(keyOf(spelling), spelling);
  }
  for (const row of [source, target]) {
    for (const spelling of [row.name, ...row.spellings]) {
      if (!names.has(keyOf(spelling))) names.set(keyOf(spelling), spelling);
    }
  }
  names.delete(keyOf(name));
  return [
    ...groups.filter(group => !joined.has(keyOf(group.name))),
    { name, members: [...names.values()] },
  ];
}

export function useModelEditor(store, fleet, allModels) {
  const storageKey = `tt.modelNames.v1:${store?.scope}`;
  const [revision, refresh] = useState(0);
  const enabled = Boolean(store);
  const names = useMemo(() => enabled ? readNames(storageKey) : new Map(), [storageKey, revision, enabled]);
  const identities = useMemo(() => modelRowIdentities(fleet), [fleet]);
  if (!store) return null;
  const entries = new Map(allModels.map(model => [model.id, {
    id: model.id,
    name: model.name,
    label: names.get(model.id) || model.name,
    usage: model.usage,
    spellings: identities.spellings.get(model.id) || [],
  }]));
  function rename(item, value) {
    const next = value.trim();
    if (!next) return copy("settings.model_groups.error.name");
    const saved = readNames(storageKey);
    const duplicate = [...entries.values()].some(other => other.id !== item.id &&
      [other.label, other.name, ...other.spellings].some(name => keyOf(name) === keyOf(next)));
    if (next !== item.name && (duplicate || [...saved].some(([id, name]) => id !== item.id && keyOf(name) === keyOf(next)))) {
      return copy("usage.models.duplicate");
    }
    if (next === item.name) saved.delete(item.id);
    else saved.set(item.id, next);
    try {
      localStorage.setItem(storageKey, JSON.stringify([...saved]));
      refresh(n => n + 1);
      return null;
    } catch {
      return copy("usage.models.save_error");
    }
  }
  return {
    ...store, entries, rename,
    entry: model => entries.get(model.groupName || identities.byName.get(keyOf(model.name)) || keyOf(model.name)),
  };
}

export function ModelRowActions({ item, editor, editing, onEdit }) {
  const { formatTokens } = useTokenFormat();
  const [name, setName] = useState("");
  const [targetId, setTargetId] = useState(null);
  const [failure, setFailure] = useState(null);
  const merging = editing === "merge";
  const otherModels = () => [...editor.entries.values()].filter(other => other.id !== item.id);
  const targets = merging ? otherModels() : [];
  const target = targets.find(other => other.id === targetId);
  const renameLabel = copy("usage.models.rename", { name: item.label });
  const mergeLabel = copy("usage.models.merge", { name: item.label });
  const canMerge = Boolean(editor.replace && editor.entries.size > 1);
  function begin(mode) {
    setFailure(null);
    setName(item.label);
    if (mode === "merge") {
      const options = otherModels();
      setTargetId(options.find(other => other.id !== "unknown")?.id ?? options[0]?.id);
    }
    onEdit(mode);
  }
  function saveName(next) {
    const error = editor.rename(item, next);
    if (error) setFailure(error);
    else onEdit(null);
  }
  async function submit(event) {
    event.preventDefault();
    if (editor.busy) return;
    if (!merging) return saveName(name);
    if (!target || !canMerge) return;
    setFailure(null);
    const groups = mergeModelRows(editor.groups, item, target);
    if (await editor.replace(groups)) onEdit(null);
    else setFailure(copy("settings.model_groups.error.save"));
  }
  return (
    <>
      <div className="tt-model-actions">
        <button type="button" className="tt-focus-ring" disabled={editor.busy || !canMerge}
          aria-label={mergeLabel} title={canMerge ? mergeLabel : copy("usage.models.unavailable")}
          onClick={() => begin("merge")}>
          <Merge size={14} aria-hidden />
        </button>
        <button type="button" className="tt-focus-ring" disabled={editor.busy}
          aria-label={renameLabel} title={renameLabel} onClick={() => begin("rename")}>
          <Pencil size={14} aria-hidden />
        </button>
      </div>
      {editing && (
        <form className="tt-model-editor" aria-label={merging ? mergeLabel : renameLabel} onSubmit={submit}
          onKeyDown={event => {
            if (event.key === "Escape" && !event.defaultPrevented && !editor.busy) onEdit(null);
          }}>
          <div className="break-all font-medium">{merging ? mergeLabel : renameLabel}</div>
          {merging ? (
            <>
              <Select
                ariaLabel={copy("settings.model_groups.form.name")}
                value={target?.id || null}
                options={targets.map(other => ({ value: other.id, label: other.label }))}
                className="w-full min-w-0 text-xs"
                disabled={editor.busy}
                onValueChange={value => { setFailure(null); setTargetId(value); }}
              />
              {target && (
                <p className="break-words text-oai-gray-500 dark:text-oai-gray-400">
                  {copy("usage.models.preview", {
                    name: target.label, total: formatTokens((item.usage || 0) + (target.usage || 0)),
                  })}
                </p>
              )}
            </>
          ) : (
            <>
              <input autoFocus type="text" maxLength={100} autoComplete="off" spellCheck={false}
                aria-label={copy("settings.model_groups.form.name")} className="tt-focus-ring rounded-lg border bg-transparent px-3 py-2"
                value={name} onFocus={event => event.target.select()}
                onChange={event => { setFailure(null); setName(event.target.value); }} />
              <p className="break-all text-oai-gray-500 dark:text-oai-gray-400">
                {copy("usage.models.local", { name: item.name })}
              </p>
            </>
          )}
          {failure && <p role="alert" className="text-red-500">{failure}</p>}
          <div className="flex flex-wrap items-center justify-end gap-2">
            {!merging && item.label !== item.name && (
              <button type="button" className="mr-auto" onClick={() => saveName(item.name)}>{copy("usage.models.restore")}</button>
            )}
            <button type="button" disabled={editor.busy} onClick={() => onEdit(null)}>{copy("shared.action.cancel")}</button>
            <button type="submit" disabled={editor.busy || (merging ? !target || !canMerge : !name.trim())}>
              {merging ? copy("dashboard.device_card.merge_confirm") : copy("dashboard.device_card.rename_save")}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
