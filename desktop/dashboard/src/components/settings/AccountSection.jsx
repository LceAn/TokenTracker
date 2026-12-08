import React, { useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, ExternalLink, LogOut } from "lucide-react";
import { siteUrl } from "../../lib/config";
import { copy } from "../../lib/copy";
import { isOfficialInsforgeInstance } from "../../lib/insforge-config";
import { useAccountProfileSettings } from "./useAccountProfileSettings.js";
import { PublicProfileFields, SignedOutAccountSection } from "./AccountSectionParts.jsx";
import { OfficialAccountCard } from "./OfficialAccountCard.jsx";
import { SectionCard, SettingsRow, ToggleSwitch } from "./Controls.jsx";
import { Button } from "../../ui/components/Button.jsx";

export function AccountSection({ settings } = {}) {
  return settings ? <AccountProfileSection settings={settings} /> : <StandaloneAccountSection />;
}

function StandaloneAccountSection() {
  const settings = useAccountProfileSettings();
  return <AccountProfileSection settings={settings} />;
}

function AccountProfileSection({ settings }) {
  if (!settings.enabled) return null;
  if (!settings.signedIn) { return <SignedOutAccountSection />; }

  return (
    <div className="space-y-4">
      <SectionCard
        title={copy("settings.account.current.title")}
        action={<SignOutButton onSignOut={settings.signOut} />}
      >
        <AvatarRow avatar={settings.avatar} name={settings.name} />
        <IdentityRow name={settings.name} email={settings.email} />
        <SettingsRow label={copy("settings.account.current.server")} hint={serverName(settings)} />
        <UserIdRow userId={settings.userId} />
      </SectionCard>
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
      {/* Built without JSX: the hardcode guard reads everything between a
          tag's closing angle bracket and the next tag as page text. */}
      {isOfficialInsforgeInstance()
        ? null
        : React.createElement(OfficialAccountCard, { signedIn: settings.signedIn, getAccessToken: settings.getAccessToken })}
    </div>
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

// The picture the header shows, changed here. A local file is squared and
// shrunk before it is sent, so the profile column stays small.
function AvatarRow({ avatar, name }) {
  const inputRef = useRef(null);
  const label = typeof name?.displayName === "string" ? name.displayName : "";
  const initial = label.trim().slice(0, 1).toUpperCase() || "·";
  const busy = Boolean(avatar?.saving);
  const url = typeof avatar?.url === "string" ? avatar.url : "";
  const problemKey = AVATAR_ERROR_KEYS[avatar?.problem] || null;
  const problem = problemKey ? copy(problemKey) : null;

  return (
    <div className="flex flex-wrap items-center gap-4 py-3">
      <span
        data-testid="account-avatar"
        className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-oai-gray-100 text-lg font-medium text-oai-gray-500 dark:bg-oai-gray-800 dark:text-oai-gray-400"
      >
        {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : initial}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-oai-gray-900 dark:text-oai-gray-200">{copy("settings.account.avatar.title")}</p>
        <p className="mt-0.5 text-xs text-oai-gray-500 dark:text-oai-gray-400">
          {problem || copy("settings.account.avatar.hint")}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) avatar?.choose?.(file);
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
    </div>
  );
}

// Which server the account lives on. The auth context names a private
// instance by its host; the official cloud goes by its name.
function serverName(settings) {
  if (isOfficialInsforgeInstance()) return copy("settings.instance.official");
  return settings.connectionHost || copy("settings.instance.option.hosted");
}

// Who is signed in, at a glance: the first letter of the name, the name, and
// the address under it.
function IdentityRow({ name, email }) {
  const shown = name?.customDisplayName || name?.displayName || email || "";
  const initial = (Array.from(shown.trim())[0] || "?").toUpperCase();
  return (
    <div className="flex items-center gap-3 py-3">
      <span
        aria-hidden
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-oai-gray-900 text-sm font-semibold text-white dark:bg-white dark:text-oai-gray-950"
      >
        {initial}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-oai-gray-900 dark:text-oai-gray-100">{shown}</p>
        {email && shown !== email ? (
          <p className="truncate text-xs text-oai-gray-500 dark:text-oai-gray-400">{email}</p>
        ) : null}
      </div>
    </div>
  );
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
