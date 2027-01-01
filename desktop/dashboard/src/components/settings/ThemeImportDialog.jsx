// This fork: the dialog a theme is pasted into (tt-theme/v1), with whatever is
// the matter with it said beside the box. Applying is the page's; this only
// holds the text and shows the problems.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every block of
// markup here sits directly inside a function of its own.
import React, { useEffect, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { copy } from "../../lib/copy";
import { askedNames } from "../../ui/theme/unlock.js";
import { Control } from "../../ui/components/GlassControls.jsx";

/** One problem with a theme, as a sentence: where, and what is the matter. */
export function problemText(problem) {
  const { path, reason } = problem;
  const at = { path };
  // Said without a place, since it is in the field's own name.
  if (reason === "pack") return copy("studio.invalid");
  if (reason === "schema") return copy("settings.theme.problem.schema");
  if (reason === "id") return copy("settings.theme.problem.id");
  if (reason === "name") return copy("settings.theme.problem.name");
  if (reason === "text") return copy("settings.theme.problem.text");
  if (reason === "version") return copy("settings.theme.problem.version");
  if (reason === "image") return copy("settings.theme.problem.image");
  if (reason === "unlock") return copy("settings.theme.problem.unlock");
  // Nothing the matter with how it is written (this fork): a theme of the app's own, kept shut until a badge is held. `ask` is what it asks.
  if (reason === "locked") return copy("settings.theme.problem.locked", askedNames(problem.ask));
  // Said of a place.
  if (reason === "object") return path ? copy("settings.theme.problem.section", at) : copy("settings.theme.problem.whole");
  if (reason === "missing") return copy("settings.theme.problem.missing", at);
  if (reason === "color") return copy("settings.theme.problem.color", at);
  if (reason === "contrast") return copy("settings.theme.problem.contrast", at);
  if (reason === "boolean") return copy("settings.theme.problem.boolean", at);
  if (reason === "number") return copy("settings.theme.problem.number", at);
  if (reason === "range") return copy("settings.theme.problem.range", at);
  return copy("settings.theme.problem.choice", at);
}

function Problems({ problems }) {
  if (problems.length === 0) return null;
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-500/40 dark:bg-red-500/10">
      <p className="text-xs font-medium text-red-700 dark:text-red-300">{copy("settings.theme.import_problem")}</p>
      <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-red-700 dark:text-red-300">
        {problems.map((problem, index) => (
          <li key={`${problem.path}-${problem.reason}-${index}`}>{problemText(problem)}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * `onApply(text)` is given what was pasted. If it was a theme the page closes
 * the dialog; if not, it hands the problems back through `problems`.
 */
export function ThemeImportDialog({ open, problems, onClose, onApply }) {
  const [text, setText] = useState("");
  // What was typed does not outlive the dialog, and the problems of what was
  // last brought in are kept for the reader until something else is pasted.
  useEffect(() => {
    if (!open) setText("");
  }, [open]);
  function apply() {
    onApply(text);
  }
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-[2px] transition-opacity duration-200 ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Viewport className="fixed inset-0 z-[101] flex items-start justify-center overflow-y-auto p-4 sm:p-6">
          <Dialog.Popup className="relative w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl ring-1 ring-oai-gray-200 dark:bg-oai-gray-900 dark:ring-oai-gray-800">
            <Dialog.Title className="text-base font-semibold text-oai-black dark:text-oai-white">
              {copy("settings.theme.import_paste")}
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-oai-gray-500 dark:text-oai-gray-400">
              {copy("settings.theme.paste_hint")}
            </Dialog.Description>
            <Dialog.Close
              render={<Control />}
              aria-label={copy("settings.theme.close")}
              title={copy("settings.theme.close")}
              className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-lg text-oai-gray-500 transition-colors hover:bg-oai-gray-100 hover:text-oai-black dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500"
            >
              <X className="h-4 w-4" aria-hidden />
            </Dialog.Close>
            <textarea
              aria-label={copy("settings.theme.paste_area")}
              value={text}
              onChange={(event) => setText(event.target.value)}
              spellCheck={false}
              rows={8}
              className="mt-4 w-full resize-y rounded-lg border border-oai-gray-200 bg-oai-gray-50 p-3 font-mono text-xs text-oai-black focus:border-oai-brand-500 dark:border-oai-gray-700 dark:bg-oai-gray-950 dark:text-oai-white"
            />
            <Problems problems={problems} />
            <div className="mt-4 flex justify-end gap-2">
              <Control
                type="button"
                onClick={onClose}
                className="inline-flex h-9 items-center rounded-lg border border-oai-gray-200 px-3 text-xs font-medium text-oai-gray-600 transition-colors hover:bg-oai-gray-100 hover:text-oai-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500 dark:border-oai-gray-800 dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-white"
              >
                {copy("settings.theme.cancel")}
              </Control>
              <Control
                type="button"
                material="tinted"
                onClick={apply}
                disabled={text.trim() === ""}
                className="inline-flex h-9 items-center rounded-lg bg-oai-brand-600 px-3 text-xs font-medium text-white transition-colors hover:bg-oai-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500 disabled:opacity-50"
              >
                {copy("settings.theme.import_apply")}
              </Control>
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
