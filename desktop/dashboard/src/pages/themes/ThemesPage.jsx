// This fork: the site's themes page (/themes) — the themes that come with the
// app, each with its code to copy and paste under Settings → Appearance →
// Theme, and how a theme is made, so someone can make one of their own.
//
// A theme that asks for a badge has no code to carry away until the signed-in
// account holds it; its card says what opens it.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every block of
// markup here sits directly inside a function of its own, and every word of
// the page comes from the copy registry.
import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { siteUrl } from "../../lib/config";
import { copy } from "../../lib/copy";
import { parseTheme, serializeTheme } from "../../lib/theme/schema";
import { previewOf } from "../../lib/theme/tokens";
import { ISSUES_URL } from "../../lib/release-repo";
import { safeWriteClipboard } from "../../lib/safe-browser";
import { BUILT_IN_THEMES, DEFAULT_PREVIEW } from "../../content/themes/built-ins.js";
import { showToast } from "../../ui/components/Toast.jsx";
import { PublicPageShell } from "../../ui/public/PublicPageShell.jsx";
import { ThemePreview, themeName } from "../../ui/theme/ThemePreview.jsx";
import { useThemeSchema } from "../../ui/foundation/ThemeSchemaProvider.jsx";
import { useThemeUnlock } from "../../hooks/use-theme-unlock.js";
import { unlockText, unlockOf } from "../../ui/theme/unlock.js";

const BUTTON = "inline-flex min-h-9 items-center rounded-lg bg-oai-brand-600 px-3 text-xs font-medium text-white no-underline transition-colors hover:bg-oai-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500 dark:text-oai-gray-950";

/** The theme's code: copied if the clipboard takes it; laid out to copy by hand where it does not. */
function ThemeCode({ theme }) {
  const [state, setState] = useState("idle");
  const share = async () => {
    const copied = await safeWriteClipboard(serializeTheme(theme));
    setState(copied ? "copied" : "shown");
    if (copied) showToast({ title: copy("themes.copied"), timeout: 5000 });
  };
  return (
    <div className="mt-4">
      <button type="button" onClick={share} className={BUTTON}>
        {copy("themes.copy")}
      </button>
      {state === "shown" ? (
        <pre className="mt-3 max-h-48 overflow-auto rounded-lg border border-oai-gray-200 p-3 text-[11px] leading-4 dark:border-oai-gray-800">
          {serializeTheme(theme)}
        </pre>
      ) : null}
    </div>
  );
}

// A theme that comes with the app is checked like any other before it is offered.
function offeredThemes() {
  return BUILT_IN_THEMES.map((source) => parseTheme(source).theme).filter(Boolean);
}

// What opens a theme that is shut, on its card, where its code would be.
function ShutNote({ text }) {
  return (
    <p className="mt-4 flex items-start gap-1.5 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
      <Lock size={13} className="mt-0.5 shrink-0" aria-hidden />
      <span>{text}</span>
    </p>
  );
}

function ThemeShowcase() {
  const mode = useThemeSchema().mode;
  const offered = useMemo(() => offeredThemes(), []);
  // Which of them the account may wear; nothing is said to be shut until the badges are brought.
  const gate = useThemeUnlock(offered);
  const shutOf = (theme) => (gate.settled && !gate.open(theme) ? unlockText(unlockOf(theme), { signedIn: gate.signedIn }) : null);
  const anyShut = offered.some((theme) => {
    return shutOf(theme) !== null;
  });
  return (
    <>
    <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <li>
        <article className="flex h-full flex-col rounded-xl border border-oai-gray-200 p-4 dark:border-oai-gray-800">
          <ThemePreview colours={DEFAULT_PREVIEW[mode]} />
          <h3 className="mt-3 text-sm font-semibold">{copy("settings.theme.default_name")}</h3>
          <p className="mt-1 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">{copy("themes.defaultHint")}</p>
        </article>
      </li>
      {offered.map((theme) => (
        <li key={theme.id}>
          <article id={theme.id} className="flex h-full flex-col rounded-xl border border-oai-gray-200 p-4 scroll-mt-24 dark:border-oai-gray-800">
            <ThemePreview colours={previewOf(theme)[mode]} />
            <h3 className="mt-3 text-sm font-semibold">{themeName(theme.id, theme.name)}</h3>
            {theme.author ? <p className="mt-1 text-xs text-oai-gray-500 dark:text-oai-gray-400">{copy("settings.theme.by", { name: theme.author })}</p> : null}
            <div className="mt-auto">
              {shutOf(theme) ? <ShutNote text={shutOf(theme)} /> : <ThemeCode theme={theme} />}
            </div>
          </article>
        </li>
      ))}
    </ul>
    {anyShut ? (
      <p className="mt-6 text-sm leading-6 text-oai-gray-700 dark:text-oai-gray-300">{copy("themes.unlock_note")}</p>
    ) : null}
    </>
  );
}

function HowThemeIsMade() {
  return (
    <section aria-labelledby="tt-themes-how" className="scroll-mt-24">
      <h2 id="tt-themes-how" className="text-lg font-semibold tracking-tight">
        {copy("themes.how.title")}
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-oai-gray-700 dark:text-oai-gray-300">{copy("themes.how.body")}</p>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-oai-gray-700 dark:text-oai-gray-300">{copy("themes.how.unlock")}</p>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-oai-gray-700 dark:text-oai-gray-300">{copy("themes.how.start")}</p>
      <a
        href={`${ISSUES_URL}/new/choose`}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 inline-flex min-h-9 items-center rounded-lg border border-oai-gray-200 px-3 text-xs font-medium text-oai-gray-600 no-underline transition-colors hover:bg-oai-gray-100 hover:text-oai-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500 dark:border-oai-gray-800 dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-white"
      >
        {copy("themes.share")}
      </a>
    </section>
  );
}

export function ThemesPage() {
  const pageRef = useRef(null);
  useLayoutEffect(() => {
    const scroller = pageRef.current?.parentElement;
    if (scroller) scroller.scrollTop = 0;
  }, []);
  return (
    <div ref={pageRef}>
      <PublicPageShell active="themes" share={siteUrl("/themes")}>
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{copy("themes.title")}</h1>
        <p className="mt-3 max-w-3xl text-base leading-7 text-oai-gray-700 dark:text-oai-gray-300">{copy("themes.lead")}</p>
        <ThemeShowcase />
        <div className="mt-14">
          <HowThemeIsMade />
        </div>
      </PublicPageShell>
    </div>
  );
}
