import { Control } from "../ui/components/GlassControls.jsx";
import React, { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { SearchX, TriangleAlert, Trophy, Download } from "lucide-react";
import { MetalFx } from "metal-fx";
import { copy } from "../lib/copy";
import { cn } from "../lib/cn";
import { isNativeApp } from "../lib/native-bridge.js";
import { LATEST_RELEASE_URL } from "../lib/release-repo";
import { useCurrency } from "../hooks/useCurrency.js";
import { useTheme } from "../hooks/useTheme.js";
import { ThemeToggle } from "../ui/foundation/ThemeToggle.jsx";
import { InsforgeUserHeaderControls } from "../components/InsforgeUserHeaderControls.jsx";
import { HeaderGithubStar } from "../ui/components/HeaderGithubStar.jsx";
import { SidebarBrand } from "../ui/components/SidebarBrand.jsx";
import { useLoginModal } from "../contexts/LoginModalContext.jsx";
import { useInsforgeAuth } from "../contexts/InsforgeAuthContext.jsx";
import { ProfileFailure, useLeaderboardProfileData } from "../components/leaderboard/LeaderboardProfileModal.jsx";
import { ProfilePageBody, ProfilePageSkeleton } from "../components/leaderboard/profile/ProfilePageBody.jsx";

const RELEASE_URL = LATEST_RELEASE_URL;
// The page's measure: three cards to a row, the year's heatmap two of them wide.
const WIDTH = "mx-auto w-full max-w-[1120px]";

/**
 * Standalone, shareable per-user profile page at /u/:userId. Reads the same
 * profile as the leaderboard modal and lays it out as a page of its own
 * (ProfilePageBody); renders with its own page chrome instead of a dialog.
 * Public profiles are visible to anonymous visitors (the edge function gates
 * per target).
 */
export function LeaderboardProfilePage({ auth, signedIn, sessionSoftExpired, userId }) {
  const { currency, rate } = useCurrency();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { openLoginModal } = useLoginModal();
  const { signedIn: realSignedIn, loading: authLoading, user: realUser } = useInsforgeAuth() || {};

  // Browser visitors landing on a shared profile are prime download targets;
  // hide the CTA when already running inside the native app.
  const showDownload = !isNativeApp();

  const authTokenAllowed = signedIn && !sessionSoftExpired;
  const accessToken = useMemo(() => {
    if (!authTokenAllowed) return null;
    if (typeof auth === "function") return auth;
    if (typeof auth === "string") return auth;
    if (auth && typeof auth === "object") return auth;
    return null;
  }, [auth, authTokenAllowed]);

  // The period of the board is the period of the page: the leaderboard opens a profile for the one it shows.
  const [params] = useSearchParams();
  const requested = params.get("period");
  const period = requested === "week" || requested === "month" ? requested : "total";
  const state = useLeaderboardProfileData({ userId, period, accessToken });
  const viewerId = realUser?.id || null;
  const isOwn = Boolean(viewerId && state.data?.user?.user_id && viewerId === state.data.user.user_id);

  return (
    <div className="flex flex-col min-h-screen bg-oai-gray-50 dark:bg-oai-gray-950 text-oai-black dark:text-oai-white font-oai antialiased transition-colors duration-200">
      <header className="sticky top-0 z-50 w-full px-4 pt-4 pb-2 transition-all duration-300 pointer-events-none">
        <div className={cn(WIDTH, "rounded-2xl border border-oai-gray-200/50 dark:border-white/10 bg-white/75 dark:bg-oai-gray-950/60 backdrop-blur-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.3)] flex h-14 items-center justify-between px-3 sm:px-4 pointer-events-auto transition-all duration-300")}>
          <div className="flex min-w-0 items-center gap-4">
            {/* On a phone the header has room for the mark alone, not for its name. */}
            <span className="sm:hidden">
              <SidebarBrand collapsed />
            </span>
            <span className="hidden sm:block">
              <SidebarBrand />
            </span>
            <div className="hidden sm:block scale-90 origin-left opacity-90 hover:opacity-100 transition-opacity">
              <HeaderGithubStar />
            </div>
          </div>
          <div className="tt-profile-actions flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Control as={Link}
              aria-label={copy("leaderboard.profile.nav.back")}
              to={period === "total" ? "/leaderboard" : `/leaderboard?period=${period}`}
              className="group no-underline inline-flex shrink-0 items-center gap-1.5 h-8 px-3 text-xs font-bold rounded-full border border-oai-gray-200 dark:border-white/10 bg-transparent text-oai-gray-700 dark:text-oai-gray-300 hover:bg-oai-gray-100 dark:hover:bg-white/5 hover:text-oai-black dark:hover:text-white transition-all duration-200 active:scale-95 shadow-sm"
            >
              <Trophy
                size={13}
                strokeWidth={2.5}
                aria-hidden
                className="transition-transform duration-150 ease-out group-hover:scale-110 group-hover:rotate-6"
              />
              <span className="tt-profile-back-label">{copy("leaderboard.profile.nav.back")}</span>
            </Control>

            {showDownload && (
              <MetalFx
                variant="button"
                preset="chromatic"
                theme="dark"
                borderRadius={9999}
                disableGlow
                className="!bg-black"
              >
                <Control as="a" material="tinted"
                  href={RELEASE_URL}
                  aria-label={copy("leaderboard.profile.nav.download")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group no-underline inline-flex h-8 items-center gap-1.5 px-3 text-xs font-bold rounded-full bg-black text-white transition-transform duration-200 active:scale-[0.98]"
                >
                  <Download
                    size={13}
                    strokeWidth={2.5}
                    aria-hidden
                    className="transition-transform duration-150 ease-out group-hover:translate-y-0.5"
                  />
                  <span className="hidden sm:inline">{copy("leaderboard.profile.nav.download")}</span>
                </Control>
              </MetalFx>
            )}

            {/* 已登录时优雅渲染头像，未登录时渲染高精齐平的圆角矩形幽灵 Sign In */}
            {authLoading ? (
              <div className="h-8 w-16 animate-pulse rounded-full bg-oai-gray-200 dark:bg-white/10" aria-hidden />
            ) : realSignedIn ? (
              <InsforgeUserHeaderControls />
            ) : (
              <button
                type="button"
                onClick={openLoginModal}
                className="inline-flex h-8 min-w-[76px] items-center justify-center px-3 text-xs font-bold rounded-full border border-oai-gray-200 dark:border-white/10 bg-transparent text-oai-gray-700 dark:text-oai-gray-300 hover:bg-oai-gray-100 dark:hover:bg-white/5 hover:text-oai-black dark:hover:text-white transition-all duration-200 active:scale-95 shadow-sm select-none"
              >
                {copy("header.auth.sign_in_aria")}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 pt-4 pb-10 sm:pt-6 sm:pb-16">
        <div className={WIDTH}>
          {state.loading && <ProfilePageSkeleton />}
          {!state.loading && state.error && <ProfileNotice failure={state.error} />}
          {!state.loading && !state.error && !state.data && (
            <ProfileNotice text={copy("leaderboard.profile_modal.empty")} icon={SearchX} />
          )}
          {!state.loading && !state.error && state.data && (
            <ProfilePageBody
              data={state.data}
              currency={currency}
              rate={rate}
              isOwn={isOwn}
              viewerId={viewerId}
              onSignIn={openLoginModal}
            />
          )}
        </div>
      </main>

      <footer className="border-t border-oai-gray-200 dark:border-oai-gray-900 py-8 px-4 transition-colors duration-200">
        <div className={cn(WIDTH, "flex items-center justify-between text-sm text-oai-gray-400 dark:text-oai-gray-500")}>
          <p>{copy("landing.v2.footer.line")}</p>
          <ThemeToggle theme={theme} resolvedTheme={resolvedTheme} onSetTheme={setTheme} direction="up" align="right" />
        </div>
      </footer>
    </div>
  );
}

/** What a page says when there is no profile to show: a server that has no such pages, one that failed, or a profile that is not public. */
function ProfileNotice({ failure, text, icon: Icon = TriangleAlert }) {
  return (
    <div
      role={failure ? "alert" : "status"}
      className="flex flex-col items-center gap-3 rounded-2xl bg-white px-6 py-16 text-center ring-1 ring-oai-gray-200/80 shadow-sm dark:bg-oai-gray-950 dark:ring-oai-gray-800"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-oai-gray-50 ring-1 ring-oai-gray-200 text-oai-gray-400 dark:bg-oai-gray-900/60 dark:ring-oai-gray-800 dark:text-oai-gray-500">
        <Icon size={22} strokeWidth={1.75} aria-hidden />
      </span>
      {failure ? <ProfileFailure error={failure} /> : <p className="max-w-sm text-sm leading-6 text-oai-gray-500 dark:text-oai-gray-400">{text}</p>}
      <Link
        to="/leaderboard"
        className="text-xs font-medium text-oai-brand-700 underline-offset-4 hover:underline dark:text-oai-brand-300"
      >
        {copy("leaderboard.profile.nav.back")}
      </Link>
    </div>
  );
}
