import React, { useMemo, useState } from "react";
import { ImageDown } from "lucide-react";
import { Link } from "react-router-dom";
import { WrappedLink } from "../components/WrappedLink.jsx";
import { useInsforgeAuth } from "../contexts/InsforgeAuthContext.jsx";
import { useAccountDeviceBadges, useAchievements, useCloudSyncPreference } from "../hooks/use-achievements.js";
import { useBadgeNotices } from "../hooks/use-badge-notices.js";
import { useBadgeProfile } from "../hooks/use-badge-profile.js";
import { cloudBadgesSettled, resolveCloudBadgeIdentity, useCloudBadges } from "../hooks/use-cloud-badges.js";
import { useWrappedSource, useWrappedReport } from "../hooks/use-wrapped-report";
import { copy } from "../lib/copy";
import { ISSUES_URL } from "../lib/config";
import { isLocalDashboardHost } from "../lib/host-mode.mjs";
import { isMockEnabled } from "../lib/mock-data";
import { AchievementsSection } from "../ui/achievements/AchievementsSection.jsx";
import { AnnualAwards } from "../ui/achievements/AnnualAwards.jsx";
import { BADGE_CATALOG } from "../ui/achievements/badge-catalog.js";
import { GoalReached, GoalRow } from "../ui/achievements/BadgeGoal.jsx";
import { everyBadgeAtTop, nextGoal } from "../ui/achievements/badge-goal.js";
import { buildAchievementsPoster } from "../ui/achievements/share/achievements-poster.js";
import { useThemeSchema } from "../ui/foundation/ThemeSchemaProvider.jsx";

// Lazy: 3D coin + dialog ship only when a badge is clicked.
const BadgeDetailModal = React.lazy(() => import("../ui/achievements/BadgeDetailModal.jsx"));
// This fork: the wall as a picture to share, drawn when it is asked for.
const AchievementsShareDialog = React.lazy(() => import("../ui/achievements/share/AchievementsShareDialog.jsx"));

// This fork: the cloud badges and the identity they are asked for live in a
// hook of their own now, which the Dashboard's card for the next goal shares.
export { cloudBadgesSettled, resolveCloudBadgeIdentity };

function GridSkeleton() {
  // Mirrors AchievementsSection's wide layout 1:1 so content pops in with
  // zero shift.
  return (
    <div
      className="mx-0 grid animate-pulse grid-cols-[repeat(3,max-content)] justify-between gap-y-7 sm:-mx-2 sm:grid-cols-[repeat(4,max-content)] lg:grid-cols-[repeat(5,max-content)]"
      aria-hidden
    >
      {Array.from({ length: BADGE_CATALOG.length }).map((_, index) => (
        <div key={index} className="flex w-[6.75rem] flex-col items-center px-0 pb-3 pt-4 sm:w-[7.75rem]">
          <div className="h-[108px] w-[108px] rounded-full bg-oai-gray-200 dark:bg-oai-gray-800" />
          <div className="mt-3 h-3 w-16 rounded bg-oai-gray-200 dark:bg-oai-gray-800" />
          <div className="mt-2 h-2 w-10 rounded bg-oai-gray-100 dark:bg-oai-gray-800/60" />
        </div>
      ))}
    </div>
  );
}

export default function AchievementsPage() {
  const auth = useInsforgeAuth();
  const local = useAchievements();
  // The annual badges (upstream v1.5.60): one a year, from the year in review.
  // This device's own where a local server answers, as the wall's are; on the
  // site and wherever the account is in use, the account's — asked for here.
  const wrappedSource = useWrappedSource();
  const annual = useWrappedReport(wrappedSource, {
    mode: "collection", enabled: wrappedSource.scope === "account",
  });
  const annualCollection = wrappedSource.scope === "local" ? local : annual;
  const cloud = useCloudBadges();
  const mockEnabled = isMockEnabled();
  const { signedIn, userId } = resolveCloudBadgeIdentity({
    authLoading: auth?.loading,
    authEnabled: auth?.enabled,
    authUserId: auth?.user?.id,
    mockEnabled,
  });
  // Signed in, the three badges this device computes are the account's. The
  // mock has no account to ask. What this device reports of them follows the
  // cloud sync switch, as every usage metric does.
  const cloudSyncOn = useCloudSyncPreference();
  const account = useAccountDeviceBadges({
    signedIn: signedIn && !mockEnabled,
    userId,
    getAccessToken: auth?.getAccessToken,
    local,
    cloudSyncOn,
  });
  const [selectedBadge, setSelectedBadge] = useState(null);
  const [shareOpen, setShareOpen] = useState(false);
  // The wall waits for the account's badges too: shown the device's own three
  // first, it would recolor and reorder a moment later.
  const loading = local.status === "loading" || !cloud.settled || !account.settled;
  // The account could not be asked, after asking again: said here, with the
  // way to ask once more, instead of a wall that quietly shows this device's.
  // Said still while it is being asked again.
  const syncFailed = account.reason !== null;
  const askingAgain = syncFailed && account.status === "syncing";

  // One merged wall — users think in badges, not in where a badge is
  // computed. Cloud and local records never share ids, so a flat concat is a
  // clean merge; the grid orders earned first, locked tail after.
  const merged = useMemo(
    () => [...(cloud.achievements || []), ...(account.achievements || [])],
    [cloud.achievements, account.achievements],
  );
  const earnedCount = useMemo(
    () => merged.filter((b) => (b?.tier || 0) >= 1).length,
    [merged],
  );
  const total = BADGE_CATALOG.length;
  // This fork: the badge nearest its next tier, said over the wall; and a
  // notice for what is new in either list since it was last looked at.
  const goal = useMemo(() => nextGoal(merged), [merged]);
  const atTop = useMemo(() => everyBadgeAtTop(merged), [merged]);
  const look = !mockEnabled;
  useBadgeNotices(cloud.achievements, {
    key: cloud.userId ? `account:${cloud.userId}` : null,
    ready: cloud.status === "ready",
    enabled: look,
  });
  useBadgeNotices(account.achievements, {
    key: "device",
    ready: account.settled && (account.status === "account" || account.status === "device"),
    enabled: look,
  });
  // This fork: what the account wears on an instance — a title and a showcase,
  // among the badges the instance works out — asked for once they were
  // brought. Marked on the wall, and switched in a badge's detail.
  const wears = useBadgeProfile({
    signedIn: look && signedIn,
    userId,
    getAccessToken: auth?.getAccessToken,
    enabled: cloud.status === "ready",
  });
  const worn = wears.supported
    ? { supported: true, titleId: wears.titleId, showcase: wears.showcase, wearTitle: wears.wearTitle, showFirst: wears.showFirst }
    : undefined;
  // This fork: what the share picture is to show — the badges held, under the
  // name of the signed-in account, on the site they were earned on, in the
  // colours of the theme the page wears. It is drawn when the dialog opens.
  const wornLook = useThemeSchema();
  const shareName = signedIn && !mockEnabled ? auth?.displayName || "" : "";
  const shareTheme = wornLook ? wornLook.theme : null;
  const shareMode = wornLook
    ? wornLook.mode
    : typeof document !== "undefined" && document.documentElement.classList.contains("dark")
      ? "dark"
      : "light";
  // The site the badges were earned on: the one the page is on, or, in the
  // app, the one its server names for the instance in use. In the app with no
  // account on any instance there is none to name — the server would name the
  // original project's, which has nothing of this user's.
  const shareSite = !isLocalDashboardHost() || cloud.signedIn ? undefined : "";
  const poster = useMemo(
    () => buildAchievementsPoster({ achievements: merged, total, name: shareName, site: shareSite, theme: shareTheme, mode: shareMode }),
    [merged, total, shareName, shareSite, shareTheme, shareMode],
  );

  return (
    <div className="flex flex-1 flex-col font-oai text-oai-black antialiased dark:text-oai-white">
      <main className="flex-1 pb-12 pt-8 sm:pb-16 sm:pt-10">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          {/* items-baseline: the 12/12 figure sits on the SAME baseline as
              the page title — the two big text elements read as one line. */}
          <div className="mb-7 flex items-baseline justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-3xl font-semibold tracking-tight text-oai-black dark:text-white sm:text-4xl">
                {copy("achievements.page.title")}
              </h1>
              <p className="mt-1.5 text-sm text-oai-gray-500 dark:text-oai-gray-400">
                {/* With the account's badges in use, the three are no longer
                    this device's alone, and the note under the title says so. */}
                {account.scope === "account"
                  ? copy("achievements.scope.account")
                  : copy("achievements.page.local_note")}
              </p>
              {worn && (
                <p data-badge-profile-hint className="mt-1 text-xs text-oai-gray-400 dark:text-oai-gray-500">
                  {copy("achievements.profile.hint")}
                </p>
              )}
            </div>
            {!loading && (
              <div className="shrink-0 text-right">
                <div className="font-mono text-2xl font-semibold leading-none tabular-nums text-oai-black dark:text-white">
                  {earnedCount}
                  <span className="text-oai-gray-400 dark:text-oai-gray-600">/{total}</span>
                </div>
                <div className="mt-2 h-1 w-24 overflow-hidden rounded-full bg-oai-gray-200 dark:bg-oai-gray-800">
                  <div
                    className="h-full rounded-full bg-oai-brand-600 transition-[width] duration-500"
                    style={{ width: `${Math.round((earnedCount / total) * 100)}%` }}
                  />
                </div>
                {/* This fork: the wall as a picture, once there is one badge to show. */}
                <button
                  type="button"
                  data-achievements-share
                  onClick={() => setShareOpen(true)}
                  disabled={earnedCount < 1}
                  title={earnedCount < 1 ? copy("achievements.share.disabled") : undefined}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-oai-gray-200 px-2.5 py-1.5 text-xs font-medium text-oai-gray-600 transition-colors duration-200 hover:border-oai-gray-300 hover:bg-oai-gray-100 active:scale-[0.98] disabled:cursor-default disabled:opacity-50 disabled:hover:border-oai-gray-200 disabled:hover:bg-transparent dark:border-oai-gray-800 dark:text-oai-gray-300 dark:hover:border-oai-gray-700 dark:hover:bg-oai-gray-900 dark:disabled:hover:border-oai-gray-800 dark:disabled:hover:bg-transparent"
                >
                  <ImageDown size={14} strokeWidth={2} aria-hidden />
                  {copy("achievements.share.action")}
                </button>
              </div>
            )}
          </div>

          {syncFailed && (
            <div
              data-badge-sync-note
              className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-500/10"
            >
              <p className="min-w-0 text-sm text-amber-800 dark:text-amber-200">
                {copy("achievements.sync.unavailable", {
                  reason: copy(`achievements.sync.reason.${account.reason}`),
                })}
              </p>
              <button
                type="button"
                onClick={account.retry}
                disabled={askingAgain}
                aria-busy={askingAgain}
                className="shrink-0 rounded-lg border border-amber-300 px-3 py-1.5 text-sm font-medium text-amber-800 transition-colors duration-200 hover:bg-amber-100 active:scale-[0.98] disabled:cursor-default disabled:opacity-60 disabled:hover:bg-transparent dark:border-amber-500/40 dark:text-amber-200 dark:hover:bg-amber-500/10 dark:disabled:hover:bg-transparent"
              >
                {copy("achievements.sync.retry")}
              </button>
            </div>
          )}

          {!cloud.signedIn && !loading && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-oai-gray-200 bg-oai-gray-50 px-4 py-3 dark:border-oai-gray-800 dark:bg-oai-gray-900/60">
              <p className="text-sm text-oai-gray-600 dark:text-oai-gray-300">
                {copy("achievements.signin.prompt")}
              </p>
              <Link
                to="/login"
                className="shrink-0 rounded-lg bg-oai-brand-600 px-3 py-1.5 text-sm font-medium text-white transition-colors duration-200 hover:bg-oai-brand-700 active:scale-[0.98]"
              >
                {copy("achievements.signin.action")}
              </Link>
            </div>
          )}

          {!loading && (goal || atTop) && (
            <div
              data-next-goal
              className="mb-6 rounded-xl border border-oai-gray-200 bg-oai-gray-50 px-4 py-3 dark:border-oai-gray-800 dark:bg-oai-gray-900/60"
            >
              <div className="text-xs font-medium text-oai-gray-500 dark:text-oai-gray-400">
                {copy("achievements.goal.title")}
              </div>
              {goal ? (
                <div className="mt-2 flex max-w-md items-center gap-3">
                  <GoalRow goal={goal} />
                </div>
              ) : (
                <div className="mt-2">
                  <GoalReached />
                </div>
              )}
            </div>
          )}

          {wrappedSource.scope === "account" && annual.status === "error" ? (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-oai-gray-200 bg-oai-gray-50 px-4 py-3 text-sm text-oai-gray-600 dark:border-oai-gray-800 dark:bg-oai-gray-900/60 dark:text-oai-gray-300">
              <p>{copy("wrapped.account_error")}</p>
              <WrappedLink className="cursor-pointer underline" to="/wrapped?from=achievements">
                {copy("wrapped.open")}
              </WrappedLink>
            </div>
          ) : (
            <AnnualAwards
              key={wrappedSource.owner}
              scope={wrappedSource.scope}
              awards={annualCollection.annualAwards}
              catalog={annualCollection.annualCatalog}
            />
          )}

          {loading ? (
            <GridSkeleton />
          ) : (
            <>
              <AchievementsSection
                achievements={merged}
                isOwn
                deviceBadgeScope={account.scope}
                columns="wide"
                size="lg"
                animateIn
                titleId={worn?.titleId ?? null}
                showcase={worn?.showcase ?? null}
                withheld={cloud.withheld}
                onSelect={setSelectedBadge}
              />
              <p className="mt-10 text-center text-xs text-oai-gray-400 dark:text-oai-gray-500">
                {copy("achievements.page.suggest")}{" "}
                <a
                  href={ISSUES_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-oai-gray-300 underline-offset-2 transition-colors hover:text-oai-gray-700 hover:decoration-oai-gray-500 dark:decoration-oai-gray-600 dark:hover:text-oai-gray-300"
                >
                  {copy("achievements.page.suggest_link")}
                </a>
              </p>
            </>
          )}
        </div>
      </main>

      {selectedBadge && (
        <React.Suspense fallback={null}>
          <BadgeDetailModal badge={selectedBadge} onClose={() => setSelectedBadge(null)} profile={worn} withheld={cloud.withheld} />
        </React.Suspense>
      )}
      {shareOpen && (
        <React.Suspense fallback={null}>
          <AchievementsShareDialog open data={poster} onClose={() => setShareOpen(false)} />
        </React.Suspense>
      )}
    </div>
  );
}
