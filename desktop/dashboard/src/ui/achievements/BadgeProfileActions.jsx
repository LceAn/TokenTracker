// This fork: the two things a user does with a badge they hold on an instance
// of their own — wear it as their title, and put it first on their profile —
// as two switches in the badge's detail. Only the badges an instance works out
// can be worn, and only while the instance keeps titles (self-host step 21);
// the page says whether it does, and passes the switches in or nothing.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every word of
// the two switches comes from the copy registry.
import React, { useState } from "react";
import { Award, Star } from "lucide-react";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { showToast } from "../components/Toast.jsx";
import { SHOWCASE_MAX } from "../../lib/badge-profile";
import { BADGE_BY_ID } from "./badge-catalog.js";

const BUTTON = "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand/60 disabled:cursor-default disabled:opacity-50";
// Off: a way to turn it on. On: what is worn now, and the way to take it off.
const OFF = "border-oai-gray-200 text-oai-gray-700 hover:border-oai-gray-300 hover:bg-oai-gray-50 dark:border-oai-gray-800 dark:text-oai-gray-300 dark:hover:border-oai-gray-700 dark:hover:bg-oai-gray-900";
const ON = "border-oai-brand-200 bg-oai-brand-50 text-oai-brand-700 hover:bg-oai-brand-100 dark:border-oai-brand-500/25 dark:bg-oai-brand-500/10 dark:text-oai-brand-300 dark:hover:bg-oai-brand-500/20";

function saidNothing() {
  // Nowhere to say it: a page without the toasts.
  try {
    showToast({
      title: copy("achievements.profile.error.failed"),
      timeout: 8000,
    });
  } catch {
    // Nothing else is to be done: the switch is back as it was.
  }
}

function Toggle({ on, disabled, title, icon: Icon, label, onClick }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={cn(BUTTON, on ? ON : OFF)}
    >
      <Icon size={13} strokeWidth={2.2} aria-hidden />
      <span>{label}</span>
    </button>
  );
}

/**
 * The two switches for a badge the user holds.
 *
 * @param {object} props
 * @param {object} props.badge the badge in the detail
 * @param {object} [props.profile] what `useBadgeProfile` gives: `supported`,
 *   `titleId`, `showcase`, `wearTitle` and `showFirst`; nothing for a page
 *   that has none to pass
 */
export function BadgeProfileActions({ badge, profile }) {
  const [busy, setBusy] = useState(false);
  const earned = (badge?.tier || 0) >= 1;
  // Only the badges an instance works out are kept there to be worn.
  const wearable = BADGE_BY_ID.get(badge?.id)?.scope === "cloud";
  if (!profile?.supported || !earned || !wearable) return null;

  const isTitle = profile.titleId === badge.id;
  const shown = profile.showcase.includes(badge.id);
  const full = !shown && profile.showcase.length >= SHOWCASE_MAX;

  const run = async (change) => {
    setBusy(true);
    const result = await change();
    setBusy(false);
    if (!result?.ok) saidNothing();
  };

  return (
    <div data-badge-profile-actions className="mt-4 flex w-full flex-wrap items-center justify-center gap-2">
      <Toggle
        on={isTitle}
        disabled={busy}
        icon={Award}
        label={copy(isTitle ? "achievements.title.clear" : "achievements.title.set")}
        onClick={() => run(() => profile.wearTitle(isTitle ? null : badge.id))}
      />
      <Toggle
        on={shown}
        disabled={busy || full}
        title={full ? copy("achievements.showcase.full") : undefined}
        icon={Star}
        label={copy(shown ? "achievements.showcase.remove" : "achievements.showcase.add")}
        onClick={() => run(() => profile.showFirst(badge.id, !shown))}
      />
    </div>
  );
}

export default BadgeProfileActions;
