import React, { useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, ExternalLink, LogOut } from "lucide-react";
import { siteUrl } from "../../lib/config";
import { copy } from "../../lib/copy";
import { isOfficialInsforgeInstance } from "../../lib/insforge-config";
import { useSectionView } from "../../hooks/use-section-view.js";
import { CLOUD_VIEW, CLOUD_VIEWS, CloudSection, isCloudView } from "./CloudSection.jsx";
import { useAccountProfileSettings } from "./useAccountProfileSettings.js";
import { PublicProfileFields, SignedOutAccountSection } from "./AccountSectionParts.jsx";
import { OfficialAccountCard } from "./OfficialAccountCard.jsx";
import { SectionCard, SettingsRow, ToggleSwitch } from "./Controls.jsx";
import { SectionTabs } from "./SectionTabs.jsx";
import { Button } from "../../ui/components/Button.jsx";

// Profile has pages of its own, chosen at the top: the account itself, the
// public profile others can see, and the cloud service, which brings pages of
// its own under that. The public profile is there only for someone signed in;
// where this server has no sign-in at all, only the cloud service is left,
// as it takes a guest too.
const ACCOUNT_VIEW = "account";
const PROFILE_VIEW = "profile";
const VIEW_OPTIONS = [
  { id: ACCOUNT_VIEW, label: "settings.account.view.account" },
  { id: PROFILE_VIEW, label: "settings.account.view.profile" },
  { id: CLOUD_VIEW, label: "settings.section.cloud" },
];

/**
 * @param {object} props
 * @param {object} [props.settings] - the shared account settings; read here
 *   when not handed over.
 * @param {boolean} [props.active] - whether Profile is the section shown.
 *   Sections stay mounted while hidden, so the cloud cards wait for this.
 */
export function AccountSection({ settings, active = true } = {}) {
  return settings ? <ProfilePages settings={settings} active={active} /> : <StandaloneProfileSection active={active} />;
}

function StandaloneProfileSection({ active }) {
  const settings = useAccountProfileSettings();
  return <ProfilePages settings={settings} active={active} />;
}

function ProfilePages({ settings, active }) {
  const ownPages = !settings.enabled ? [] : settings.signedIn ? [ACCOUNT_VIEW, PROFILE_VIEW] : [ACCOUNT_VIEW];
  // Every page Cloud has is one of this section's views too, so the address
  // can name any of them.
  const views = [...ownPages, ...CLOUD_VIEWS];
  const { view, selectView } = useSectionView(views, ownPages.length ? undefined : { defaultView: CLOUD_VIEW });
  const cloud = isCloudView(view);
  // One page needs no choosing: with none of its own the section is Cloud's
  // alone, and no view is named in the address.
  const pages = [...ownPages, CLOUD_VIEW];
  return (
    <div className="space-y-4">
      {pages.length === 1 ? null : (
        <SectionTabs
          ariaLabel="settings.account.view.label"
          options={VIEW_OPTIONS.filter((option) => pages.includes(option.id))}
          // Whichever of Cloud's pages is open, its tab is the one shown as chosen.
          value={cloud ? CLOUD_VIEW : view}
          onChange={selectView}
        />
      )}
      {/* While the session is still being restored the account is not known
          yet: say so, instead of showing the signed-out page for a moment
          (upstream v1.5.56). */}
      {view === ACCOUNT_VIEW && settings.loading ? (
        <SectionCard title={copy("settings.section.account")}>
          <p role="status" className="py-3 text-sm text-oai-gray-500">
            {copy(settings.reconnecting ? "auth.reconnect.pending" : "auth.callback.processing")}
          </p>
        </SectionCard>
      ) : null}
      {view === ACCOUNT_VIEW && !settings.loading && settings.signedIn ? <AccountPage settings={settings} /> : null}
      {view === ACCOUNT_VIEW && !settings.loading && !settings.signedIn ? <SignedOutAccountSection /> : null}
      {view === PROFILE_VIEW ? <PublicProfilePage settings={settings} /> : null}
      {/* Set in from the edge and joined to its tab, the way a page under
          another one is marked in the sidebar. The type scale, and the width
          its cards are laid out by, are the cloud page's own. It keeps what it
          loaded while another page is shown, as it did as a section of its
          own; `active` tells its cards to wait until it is the one shown. */}
      <div
        data-settings-panel="cloud"
        className="tt-cloud-settings border-l-2 border-oai-gray-200 pl-4 dark:border-oai-gray-800"
        hidden={!cloud}
      >
        <CloudSection settings={settings} active={active && cloud} />
      </div>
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
