import React, { useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, ExternalLink, LogOut } from "lucide-react";
import { siteUrl } from "../../lib/config";
import { copy } from "../../lib/copy";
import { isOfficialInsforgeInstance } from "../../lib/insforge-config";
import { useSectionView } from "../../hooks/use-section-view.js";
import { useAccountProfileSettings } from "./useAccountProfileSettings.js";
import { PublicProfileFields, SignedOutAccountSection } from "./AccountSectionParts.jsx";
import { OfficialAccountCard } from "./OfficialAccountCard.jsx";
import { SectionCard, SettingsRow, ToggleSwitch } from "./Controls.jsx";
import { SectionTabs } from "./SectionTabs.jsx";
import { Button } from "../../ui/components/Button.jsx";

// Account has two pages of its own, chosen at the top: the account itself —
// where to sign in, who is signed in — and the public profile others can see.
// The public profile is there only for someone signed in; where this server
// has no sign-in at all, the account page says so. The cloud service, with
// its server, devices and billing, is a section of its own.
const ACCOUNT_VIEW = "account";
const PROFILE_VIEW = "profile";
const VIEW_OPTIONS = [
  { id: ACCOUNT_VIEW, label: "settings.account.view.account" },
  { id: PROFILE_VIEW, label: "settings.account.view.profile" },
];

/**
 * @param {object} props
 * @param {object} [props.settings] - the shared account settings; read here
 *   when not handed over.
 */
export function AccountSection({ settings } = {}) {
  return settings ? <AccountPages settings={settings} /> : <StandaloneAccountSection />;
}

function StandaloneAccountSection() {
  const settings = useAccountProfileSettings();
  return <AccountPages settings={settings} />;
}

function AccountPages({ settings }) {
  const pages = settings.signedIn ? [ACCOUNT_VIEW, PROFILE_VIEW] : [ACCOUNT_VIEW];
  const { view, selectView } = useSectionView(pages);
  return (
    <div className="space-y-4">
      {/* One page needs no choosing: only someone signed in has a second. */}
      {pages.length === 1 ? null : (
        <SectionTabs
          ariaLabel="settings.account.view.label"
          options={VIEW_OPTIONS}
          value={view}
          onChange={selectView}
        />
      )}
      {/* While the session is still being restored the account is not known
          yet: say so, instead of showing the signed-out page for a moment
          (upstream v1.5.56). */}
      {/* While the session is being restored the account is not known
          yet: say so, instead of showing the signed-out page for a moment
          (upstream v1.5.56). Said too, from upstream v1.5.67 (#1293): why it
          is taking another try, with the way to ask again. */}
      {view === ACCOUNT_VIEW && settings.loading ? (
        <SectionCard title={copy("settings.section.account")}>
          <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p role="status" className="text-sm text-oai-gray-500">
                {copy(settings.reconnecting ? "auth.reconnect.pending" : "auth.callback.processing")}
              </p>
              {settings.reconnectError ? (
                <p className="mt-1 break-all text-xs text-oai-gray-400">{settings.reconnectError}</p>
              ) : null}
            </div>
            {settings.reconnecting && typeof settings.retryRestore === "function" ? (
              <Button variant="secondary" size="sm" glass={false} onClick={settings.retryRestore}>
                {copy("auth.reconnect.retry")}
              </Button>
            ) : null}
          </div>
        </SectionCard>
      ) : null}
      {view === ACCOUNT_VIEW && !settings.loading && settings.signedIn ? <AccountPage settings={settings} /> : null}
      {view === ACCOUNT_VIEW && !settings.loading && !settings.signedIn && settings.enabled ? (
        <>
          {/* A session the server would not give back is not a signed-out
              reader: say what the server said, over the way to sign in. */}
          {settings.reconnectError ? (
            <div data-account-session-note role="status" className="rounded-md border border-amber-300/60 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-100">
              <span className="break-all">{settings.reconnectError}</span>
            </div>
          ) : null}
          <SignedOutAccountSection />
        </>
      ) : null}
      {view === ACCOUNT_VIEW && !settings.loading && !settings.enabled ? (
        <SectionCard title={copy("settings.section.account")}>
          <p className="py-3 text-sm leading-6 text-oai-gray-500 dark:text-oai-gray-400">
            {copy("settings.account.unavailable")}
          </p>
        </SectionCard>
      ) : null}
      {view === PROFILE_VIEW ? <PublicProfilePage settings={settings} /> : null}
    </div>
  );
}

// The account itself: who is signed in, on which server, and the way out. On
// a server of the user's own, the official cloud account that can be bound to
// this one follows.
function AccountPage({ settings }) {
  return (
    <>
      <SectionCard
        title={copy("settings.account.current.title")}
        action={<SignOutButton onSignOut={settings.signOut} />}
      >
        <IdentityRow avatar={settings.avatar} name={settings.name} email={settings.email} />
        <SettingsRow label={copy("settings.account.current.server")} hint={serverName(settings)} />
        <UserIdRow userId={settings.userId} />
      </SectionCard>
      {/* Built without JSX: the hardcode guard reads everything between a
          tag's closing angle bracket and the next tag as page text. */}
      {isOfficialInsforgeInstance()
        ? null
        : React.createElement(OfficialAccountCard, { signedIn: settings.signedIn, getAccessToken: settings.getAccessToken })}
    </>
  );
}

// What others can see of this account: whether it is on the leaderboard at
// all, where its page is, and the name and the GitHub link shown there.
function PublicProfilePage({ settings }) {
  return (
    <SectionCard title={copy("settings.account.publicProfile")}>
      <PublicProfileToggleRow
        checked={settings.publicProfileOn}
        disabled={settings.profileLoading || settings.profileSaving || settings.publicProfileAvailable === false}
        onChange={settings.handlePublicProfileToggle}
        unavailable={settings.publicProfileAvailable === false}
      />
      {settings.publicProfileAvailable === true ? <PublicProfileLinkRow userId={settings.userId} /> : null}
      <PublicProfileDetails visible={settings.publicProfileOn} name={settings.name} github={settings.github} />
    </SectionCard>
  );
}

// Written out rather than built from the code, so the copy registry can see
// every key this row can render.
const AVATAR_ERROR_KEYS = {
  type: "settings.account.avatar.error.type",
  size: "settings.account.avatar.error.size",
  decode: "settings.account.avatar.error.decode",
  canvas: "settings.account.avatar.error.canvas",
  save: "settings.account.avatar.error.save",
};

// Who is signed in, at a glance: the picture or the first letter of the
// name, the name, the address under it. The picture is the one the header
// shows, and it is changed here: a local file is squared and shrunk before it
// is sent, so the profile column stays small.
function IdentityRow({ avatar, name, email }) {
  const inputRef = useRef(null);
  const shown = name?.customDisplayName || name?.displayName || email || "";
  const initial = (Array.from(shown.trim())[0] || "?").toUpperCase();
  const busy = Boolean(avatar?.saving);
  const canChange = typeof avatar?.choose === "function";
  const url = typeof avatar?.url === "string" ? avatar.url : "";
  const problemKey = AVATAR_ERROR_KEYS[avatar?.problem] || null;
  const problem = problemKey ? copy(problemKey) : null;

  return (
    <div className="flex flex-wrap items-center gap-4 py-3">
      <span
        data-testid="account-avatar"
        className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-oai-gray-900 text-base font-semibold text-white dark:bg-white dark:text-oai-gray-950"
      >
        {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : initial}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-oai-gray-900 dark:text-oai-gray-100">{shown}</p>
        {email && shown !== email ? (
          <p className="truncate text-xs text-oai-gray-500 dark:text-oai-gray-400">{email}</p>
        ) : null}
        {canChange ? (
          <p className="mt-0.5 text-xs text-oai-gray-500 dark:text-oai-gray-400">
            {problem || copy("settings.account.avatar.hint")}
          </p>
        ) : null}
      </div>
      {canChange ? (
        <div className="flex shrink-0 items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) avatar.choose(file);
            }}
          />
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => inputRef.current?.click()}>
            {copy("settings.account.avatar.change")}
          </Button>
          {url ? (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => avatar?.remove?.()}>
              {copy("settings.account.avatar.remove")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// Which server the account lives on. The auth context names a private
// instance by its host; the official cloud goes by its name.
function serverName(settings) {
  if (isOfficialInsforgeInstance()) return copy("settings.instance.official");
  return settings.connectionHost || copy("settings.instance.option.hosted");
}

function UserIdRow({ userId }) {
  const [copied, setCopied] = React.useState(false);
  if (!userId) return null;

  const handleCopy = async () => {
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return;
      await navigator.clipboard.writeText(userId);
      setCopied(true);
      globalThis.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <SettingsRow
      label={copy("settings.account.userId")}
      hint={<span className="font-mono">{userId}</span>}
      control={
        <Button
          variant="secondary"
          size="sm"
          onClick={handleCopy}
          aria-label={copy("settings.account.copyUserId")}
          className="gap-1.5"
        >
          {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
          <span>{copied ? copy("settings.account.copied") : copy("settings.account.copy")}</span>
        </Button>
      }
    />
  );
}

function SignOutButton({ onSignOut }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => onSignOut()}
      className="!h-7 !px-2 text-xs text-oai-gray-500 hover:text-oai-gray-700 dark:hover:text-oai-gray-300"
    >
      <LogOut className="h-3.5 w-3.5 mr-1.5" aria-hidden />
      <span>{copy("settings.account.signOut")}</span>
    </Button>
  );
}

function PublicProfileToggleRow({ checked, disabled, onChange, unavailable }) {
  return (
    <SettingsRow
      label={copy("settings.account.showOnLeaderboard")}
      hint={copy(unavailable ? "settings.account.publicProfileUnavailable" : "settings.account.publicProfileHint")}
      control={
        <ToggleSwitch
          checked={checked}
          onChange={onChange}
          disabled={disabled}
          ariaLabel={copy("settings.account.showOnLeaderboard")}
        />
      }
    />
  );
}

// Where the profile page lives, for the one signed in: it opens from here,
// and its address can be copied to give out. The address is the site's own —
// an instance this fork runs goes by where its web page is, and a self-hosted
// deployment by its own address.
function PublicProfileLinkRow({ userId }) {
  const [copied, setCopied] = React.useState(false);
  if (!userId) return null;
  const profileUrl = siteUrl(`/u/${encodeURIComponent(userId)}`);

  const handleCopy = async () => {
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return;
      await navigator.clipboard.writeText(profileUrl);
      setCopied(true);
      globalThis.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <SettingsRow
      label={copy("settings.account.publicProfileLink")}
      hint={<span className="break-all">{profileUrl}</span>}
      control={
        <span className="inline-flex flex-wrap items-center justify-end gap-2">
          <Button as="a" href={profileUrl} target="_blank" rel="noopener noreferrer" variant="secondary" size="sm" className="gap-1.5">
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            <span>{copy("settings.account.viewPublicProfile")}</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            aria-label={copy("settings.account.copyProfileLink")}
            className="gap-1.5"
          >
            {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
            <span>{copied ? copy("settings.account.copied") : copy("settings.account.copyProfileLink")}</span>
          </Button>
        </span>
      }
    />
  );
}

function PublicProfileDetails({ visible, name, github }) {
  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <motion.div
          key="public-profile-fields"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{
            height: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
            opacity: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
          }}
          style={{ overflow: "hidden" }}
          className="divide-y divide-oai-gray-200/60 dark:divide-oai-gray-800/60"
        >
          <PublicProfileFields name={name} github={github} />
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
