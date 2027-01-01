import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary.jsx";
import { CliUpgradeNotice } from "./components/CliUpgradeNotice.jsx";
import { useLocale } from "./hooks/useLocale.js";
import { copy } from "./lib/copy";
import { ThemeProvider } from "./ui/foundation/ThemeProvider.jsx";
import { useInsforgeAuth } from "./contexts/InsforgeAuthContext.jsx";
import { LoginModalProvider } from "./contexts/LoginModalContext.jsx";
import { InstanceSwitchSignIn } from "./components/InstanceSwitchSignIn.jsx";
import { UpdatesProvider } from "./contexts/UpdatesContext.jsx";
import { cloudLoginNextPath } from "./lib/login-return-path.js";
import { getBackendBaseUrl, getLeaderboardBaseUrl } from "./lib/config";
import { isLocalDashboardHost } from "./lib/host-mode";
import { getInsforgeConnectionHost } from "./lib/insforge-config";
import { isMockEnabled } from "./lib/mock-mode";
import { wrappedSignup } from "./lib/wrapped-events";
import { isScreenshotModeEnabled } from "./lib/screenshot-mode";
import { useCloudUsageSync } from "./hooks/use-cloud-usage-sync";
import { useDeviceBadgeSync } from "./hooks/use-device-badge-sync.js";
import { useNavigationRequests } from "./hooks/use-navigation-requests.js";
import { CloudContextualPrompt } from "./components/cloud/CloudContextualPrompt.jsx";
import { clearCloudPromptIntent } from "./lib/cloud-prompt-policy.js";
import { AppLayout } from "./ui/components/Sidebar.jsx";
import { SiteContext } from "./ui/public/SiteContext.jsx";
import { LegalLinks } from "./ui/components/LegalLinks.jsx";
import { ToastProvider } from "./ui/components/Toast.jsx";
import {
  getLeaderboardPreloadContextKey,
  markDashboardMainContentVisible,
  preloadDashboardPageResources,
  preloadLeaderboardDefaultState,
} from "./lib/dashboard-preload.js";
// Telemetry beacons and modal/palette UI are not first-paint critical; lazy
// loading keeps them out of the eager entry chunk (which the anonymous share
// page also downloads). The providers above must stay eager.
// Every lazy import has a null fallback: after a deploy rotates chunk hashes,
// a client holding the old index.html gets 404s on the new chunks — a rejected
// lazy() would otherwise throw past the outer ErrorBoundary and blank the
// whole app. Telemetry/modals must never have that power.
const nullComponent = () => null;
// The two Vercel beacons put /_vercel/*/script.js on the page, and only a
// Vercel deployment serves those: anywhere else (the desktop app, another
// host) each request comes back as the page's own HTML and throws. The build
// says whether it ran on Vercel; only there are the beacons loaded at all.
const onVercel = import.meta.env.VITE_VERCEL_DEPLOYMENT === "1";
const Analytics = onVercel
  ? lazy(() =>
      import("@vercel/analytics/react")
        .then((m) => ({ default: m.Analytics }))
        .catch(() => ({ default: nullComponent })),
    )
  : nullComponent;
const SpeedInsights = onVercel
  ? lazy(() =>
      import("@vercel/speed-insights/react")
        .then((m) => ({ default: m.SpeedInsights }))
        .catch(() => ({ default: nullComponent })),
    )
  : nullComponent;
const LoginModal = lazy(() =>
  import("./components/LoginModal.jsx")
    .then((m) => ({ default: m.LoginModal }))
    .catch(() => ({ default: nullComponent })),
);
const CommandPalette = lazy(() =>
  import("./ui/dashboard/components/CommandPalette.jsx")
    .then((m) => ({ default: m.CommandPalette }))
    .catch(() => ({ default: nullComponent })),
);
const UpdatesDialog = lazy(() =>
  import("./components/updates/UpdatesDialog.jsx")
    .then((m) => ({ default: m.UpdatesDialog }))
    .catch(() => ({ default: nullComponent })),
);
// NativeAuthCallbackPage must be eager-imported: its module-level code
// captures the OAuth `insforge_code` query param synchronously at app
// boot, BEFORE the InsForge SDK's detectAuthCallback() strips it. Lazy
// loading delays the module until route render, by which point the
// param has already been removed — the page then falls through to the
// "Sign-in incomplete" failure state.
import { NativeAuthCallbackPage } from "./pages/NativeAuthCallbackPage.jsx";

// Pages are lazy-loaded so each route ships in its own chunk; keeps the
// initial main bundle small (was 1.9 MB before splitting, all 11 pages
// were bundled together). Routes are mutually exclusive, so only one
// chunk loads per navigation.
const DashboardPage = lazy(() =>
  import("./pages/DashboardPage.jsx").then((m) => ({ default: m.DashboardPage })),
);
const IpCheckPage = lazy(() => import("./pages/IpCheckPage.jsx"));
const ServiceStatusPage = lazy(() => import("./pages/ServiceStatusPage.jsx"));
const AchievementsPage = lazy(() => import("./pages/AchievementsPage.jsx"));
const WebDesk = lazy(() => import("./ui/theme/WebDesk.jsx"));
const CommunityPage = lazy(() => import("./pages/CommunityPage.jsx"));
const CommunityHome = lazy(() => import("./pages/CommunityHome.jsx"));
const PublicHeader = lazy(() => import("./ui/public/PublicPageShell.jsx").then(m => ({ default: m.PublicHeader })));
const LandingPage = lazy(() =>
  import("./pages/LandingPage.jsx").then((m) => ({ default: m.LandingPage })),
);
const LeaderboardPage = lazy(() =>
  import("./pages/LeaderboardPage.jsx").then((m) => ({ default: m.LeaderboardPage })),
);
const LeaderboardProfilePage = lazy(() =>
  import("./pages/LeaderboardProfilePage.jsx").then((m) => ({ default: m.LeaderboardProfilePage })),
);
const LimitsPage = lazy(() =>
  import("./pages/LimitsPage.jsx").then((m) => ({ default: m.LimitsPage })),
);
const LoginPage = lazy(() =>
  import("./pages/LoginPage.jsx").then((m) => ({ default: m.LoginPage })),
);
const ResetPasswordPage = lazy(() =>
  import("./pages/ResetPasswordPage.jsx").then((m) => ({ default: m.ResetPasswordPage })),
);
const DevicePage = lazy(() => import("./pages/DevicePage.jsx"));
const WrappedPage = lazy(() => import("./pages/WrappedPage.jsx"));
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage.jsx").then((m) => ({ default: m.SettingsPage })),
);
const CloudPage = lazy(() =>
  import("./pages/CloudPage.jsx").then((m) => ({ default: m.CloudPage })),
);
const CloudCheckoutPage = lazy(() =>
  import("./pages/CloudCheckoutPage.jsx").then((m) => ({ default: m.CloudCheckoutPage })),
);
const SelfHostPage = lazy(() =>
  import("./pages/SelfHostPage.jsx").then((m) => ({ default: m.SelfHostPage })),
);
const FeaturesPage = lazy(() =>
  import("./pages/FeaturesPage.jsx").then((m) => ({ default: m.FeaturesPage })),
);
// This fork: the site's themes page.
const ThemesPage = lazy(() =>
  import("./pages/themes/ThemesPage.jsx").then((m) => ({ default: m.ThemesPage })),
);
// This fork: the site's About page — what the current version brings and how it differs from the original.
const AboutPage = lazy(() =>
  import("./pages/about/AboutPage.jsx").then((m) => ({ default: m.AboutPage })),
);
const SkillsPage = lazy(() =>
  import("./pages/SkillsPage.jsx").then((m) => ({ default: m.SkillsPage })),
);
const SessionsPage = lazy(() =>
  import("./pages/SessionsPage.jsx").then((m) => ({ default: m.SessionsPage })),
);
const WidgetsPage = lazy(() =>
  import("./pages/WidgetsPage.jsx").then((m) => ({ default: m.WidgetsPage })),
);
const PetPage = lazy(() =>
  import("./pages/PetPage.jsx").then((m) => ({ default: m.PetPage })),
);
const ResetRadarPage = lazy(() =>
  import("./pages/ResetRadarPage.jsx").then((m) => ({ default: m.ResetRadarPage })),
);

export default function App() {
  // Subscribing to locale here makes App rerender on language switch, which
  // rebuilds every child element reference and triggers copy() re-evaluation
  // across the tree — without unmounting lazy-loaded pages.
  const siteLocale = useLocale();
  const { resolvedLocale } = siteLocale;
  const location = useLocation();
  const navigate = useNavigate();
  const insforge = useInsforgeAuth();
  useEffect(() => {
    if (insforge.signedIn) wrappedSignup(insforge.user);
  }, [insforge.signedIn, insforge.user]);
  useCloudUsageSync();
  // The badges this device computes reach the account from the moment the app
  // is open, whether or not the achievements page is ever shown.
  useDeviceBadgeSync();
  // This fork: what stands outside the page's tree — the notice of a badge
  // earned — asks here for the way to a page.
  useNavigationRequests();
  const lastPromptOwnerRef = useRef(null);
  useEffect(() => {
    const owner = insforge.enabled && insforge.signedIn ? insforge.user?.id : null;
    if (lastPromptOwnerRef.current === owner) return;
    if (lastPromptOwnerRef.current) clearCloudPromptIntent(lastPromptOwnerRef.current);
    if (owner) clearCloudPromptIntent(owner);
    lastPromptOwnerRef.current = owner;
  }, [insforge.enabled, insforge.signedIn, insforge.user?.id]);
  const dashboardMainContentVisibleRef = useRef(false);
  const dashboardResourcePreloadStartedRef = useRef(false);
  const leaderboardStatePreloadContextKeysRef = useRef(new Set());
  const mockEnabled = isMockEnabled();
  const screenshotMode = useMemo(() => {
    if (typeof window === "undefined") return false;
    return isScreenshotModeEnabled(window.location.search);
  }, []);
  const pathname = location?.pathname || "/";
  const pageUrl = new URL(window.location.href);
  const sharePathname = pageUrl.pathname.replace(/\/+$/, "") || "/";
  const shareMatch = sharePathname.match(/^\/share\/([^/?#]+)$/i);
  const tokenFromPath = shareMatch?.[1] || null;
  const tokenFromQuery = pageUrl.searchParams.get("token") || null;
  const publicToken = tokenFromPath || tokenFromQuery;
  const publicMode =
    sharePathname === "/share" ||
    sharePathname === "/share.html" ||
    sharePathname.startsWith("/share/");

  const isLocalMode = isLocalDashboardHost();

  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  useEffect(() => {
    if (!insforge.signedIn || insforge.loading || !["/", "/dashboard"].includes(normalizedPath)) return;
    try {
      const next = cloudLoginNextPath(window.sessionStorage.getItem("tt.cloud.return"));
      if (!next) return;
      window.sessionStorage.removeItem("tt.cloud.return");
      navigate(next, { replace: true });
    } catch { /* Account settings retains server-side order recovery. */ }
  }, [insforge.signedIn, insforge.loading, normalizedPath, navigate]);
  const isDashboardDefaultPath = normalizedPath === "/" || normalizedPath === "/dashboard";
  const isLeaderboardPath = normalizedPath === "/leaderboard";
  // Standalone shareable profile page: /u/:userId (public, anonymous-visible).
  const profileMatch = normalizedPath.match(/^\/u\/([^/]+)$/i);
  const profileUserId = profileMatch ? profileMatch[1] : null;

  const cloudAuthSignedIn = Boolean(insforge.enabled && insforge.signedIn);
  const signedIn = isLocalMode || cloudAuthSignedIn;
  const sessionSoftExpired = false;
  const baseUrl = getBackendBaseUrl();
  const isAuthGateTriggered = !signedIn && !mockEnabled && !isLocalMode;
  const leaderboardAccessMode = mockEnabled
    ? "mock"
    : insforge.loading
      ? "unavailable"
      : cloudAuthSignedIn
        ? "cloud"
        : signedIn
          ? "local"
          : "unavailable";

  const tryPreloadLeaderboardDefaultState = useCallback(() => {
    if (!dashboardMainContentVisibleRef.current) return;
    if (!mockEnabled && insforge.loading) return;
    if (!mockEnabled && !signedIn) return;
    const preloadOptions = {
      accessMode: leaderboardAccessMode,
      baseUrl: getLeaderboardBaseUrl(),
      mockEnabled,
      signedIn,
      authLoading: Boolean(insforge.loading),
      userId: cloudAuthSignedIn ? insforge.user?.id || null : null,
    };
    const contextKey = getLeaderboardPreloadContextKey(preloadOptions);
    if (leaderboardStatePreloadContextKeysRef.current.has(contextKey)) return;
    leaderboardStatePreloadContextKeysRef.current.add(contextKey);
    void preloadLeaderboardDefaultState(preloadOptions);
  }, [
    cloudAuthSignedIn,
    insforge.loading,
    insforge.user?.id,
    leaderboardAccessMode,
    mockEnabled,
    signedIn,
  ]);

  const handleDashboardMainContentVisible = useCallback(() => {
    if (!isDashboardDefaultPath) return;
    if (!dashboardMainContentVisibleRef.current) {
      dashboardMainContentVisibleRef.current = true;
      markDashboardMainContentVisible();
    }
    if (!dashboardResourcePreloadStartedRef.current) {
      dashboardResourcePreloadStartedRef.current = true;
      void preloadDashboardPageResources();
      if (isLocalMode) {
        void import("./pages/SessionsPage.jsx").catch(() => {});
      }
    }
    tryPreloadLeaderboardDefaultState();
  }, [
    isDashboardDefaultPath,
    isLocalMode,
    tryPreloadLeaderboardDefaultState,
  ]);

  useEffect(() => {
    tryPreloadLeaderboardDefaultState();
  }, [tryPreloadLeaderboardDefaultState]);

  const authObject = useMemo(() => {
    if (!insforge.enabled || !cloudAuthSignedIn) return null;
    return {
      getAccessToken: () => insforge.getAccessToken(),
      name: insforge.displayName || "",
      userId: insforge.user?.id || null,
    };
  }, [cloudAuthSignedIn, insforge]);

  // The hosted edition has a public product page of its own. Keep the
  // local app, authenticated overview, and shared reports on their own routes.
  const selfHosted = Boolean(getInsforgeConnectionHost());
  const hostedWeb = selfHosted && !isLocalMode && !mockEnabled && !screenshotMode && !publicMode;
  const visitorHome = hostedWeb && !cloudAuthSignedIn;
  let gate = isLocalMode || mockEnabled || screenshotMode || publicMode || (selfHosted && cloudAuthSignedIn) ? "dashboard" : "landing";
  if (normalizedPath === "/landing") gate = "landing";
  if (normalizedPath === "/dashboard" || normalizedPath === "/wrapped") gate = "dashboard";
  if (isLeaderboardPath) gate = "dashboard";
  if (profileUserId) gate = "dashboard";

  const isLimitsPath = normalizedPath === "/limits";
  const isSettingsPath = normalizedPath === "/settings";
  const isCloudPath = normalizedPath === "/cloud";
  const isCheckoutPath = normalizedPath === "/billing/checkout";
  const isSelfHostPath = normalizedPath === "/self-host";
  const isCommunityPath = normalizedPath === "/community";
  const isFeaturesPath = normalizedPath === "/features";
  // This fork: the site's themes page, public as /features is.
  const isThemesPath = normalizedPath === "/themes";
  // This fork: the site's About page, public as the two above are.
  const isAboutPath = normalizedPath === "/about";
  const isSkillsPath = normalizedPath === "/skills";
  const isSessionsPath = normalizedPath === "/sessions";
  const isWidgetsPath = normalizedPath === "/widgets";
  const isPetPath = normalizedPath === "/pet-settings";
  const isIpCheckPath = normalizedPath === "/ip-check";
  const isServiceStatusPath = normalizedPath === "/service-status";
  const isAchievementsPath = normalizedPath === "/achievements";
  const isResetRadarPath = normalizedPath === "/reset-radar";
  const sitePage = isFeaturesPath || isThemesPath || isAboutPath || isCommunityPath || isSelfHostPath;
  if (isResetRadarPath || isLimitsPath || isSettingsPath || isCloudPath || isCheckoutPath || sitePage || isSkillsPath || isSessionsPath || isWidgetsPath || isPetPath || isIpCheckPath || isServiceStatusPath || isAchievementsPath) gate = "dashboard";

  let PageComponent = DashboardPage;
  if (profileUserId) {
    PageComponent = LeaderboardProfilePage;
  } else if (normalizedPath === "/leaderboard") {
    PageComponent = LeaderboardPage;
  } else if (isLimitsPath) {
    PageComponent = LimitsPage;
  } else if (isSettingsPath) {
    PageComponent = SettingsPage;
  } else if (isCloudPath) {
    PageComponent = CloudPage;
  } else if (isCheckoutPath) {
    PageComponent = CloudCheckoutPage;
  } else if (isSelfHostPath) {
    PageComponent = SelfHostPage;
  } else if (isCommunityPath) {
    PageComponent = CommunityPage;
  } else if (isFeaturesPath) {
    PageComponent = FeaturesPage;
  } else if (isThemesPath) {
    PageComponent = ThemesPage;
  } else if (isAboutPath) {
    PageComponent = AboutPage;
  } else if (isSkillsPath) {
    PageComponent = SkillsPage;
  } else if (isSessionsPath) {
    PageComponent = SessionsPage;
  } else if (isWidgetsPath) {
    PageComponent = WidgetsPage;
  } else if (isPetPath) {
    PageComponent = PetPage;
  } else if (isIpCheckPath) {
    PageComponent = IpCheckPage;
  } else if (isServiceStatusPath) {
    PageComponent = ServiceStatusPage;
  } else if (isAchievementsPath) {
    PageComponent = AchievementsPage;
  } else if (isResetRadarPath) {
    PageComponent = ResetRadarPage;
  }

  // This fork: /features and /themes are pages of the site, with a header and
  // a footer of their own; they are not given the app's sidebar.
  const showSidebar =
    !sitePage && !publicMode &&
    (!isAuthGateTriggered || (!hostedWeb && (isCloudPath || isCheckoutPath || isSelfHostPath || isResetRadarPath))) &&
    (normalizedPath === "/dashboard" ||
      normalizedPath === "/" ||
      isLeaderboardPath ||
      isLimitsPath ||
      isSettingsPath ||
      isCloudPath ||
      isCheckoutPath ||
      isSelfHostPath ||
      isSkillsPath ||
      isSessionsPath ||
      isWidgetsPath ||
      isPetPath ||
      isIpCheckPath ||
      isServiceStatusPath ||
      isAchievementsPath ||
      isResetRadarPath);

  // Only pages displaying private account data need a session. The other
  // tools show public content or desktop previews and gate actions themselves.
  const privatePage = normalizedPath === "/dashboard" || normalizedPath === "/wrapped"
    || isSettingsPath || isSessionsPath;
  const publicHostNeedsLogin = !isLocalMode && !cloudAuthSignedIn && !publicMode && privatePage;
  if (publicHostNeedsLogin && insforge.loading) return null;
  if (publicHostNeedsLogin) {
    const params = new URLSearchParams(location.search);
    for (const key of ["insforge_code", "code", "state", "access_token", "refresh_token"]) params.delete(key);
    const query = params.toString();
    const next = encodeURIComponent(location.pathname + (query ? `?${query}` : ""));
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  let content = null;
  let hasLandingFooter = false;
  if (normalizedPath === "/auth/callback" || normalizedPath === "/auth/native-callback") {
    content = <NativeAuthCallbackPage />;
  } else if (normalizedPath === "/login") {
    content = <LoginPage />;
  } else if (normalizedPath === "/reset-password") {
    content = <ResetPasswordPage />;
  } else if (normalizedPath === "/device") {
    // Headless-CLI device-flow approval page. Standalone (no sidebar) so
    // unsigned visitors hit the embedded sign-in CTA without sidebar nav
    // confusion. Auth check happens inside DevicePage itself.
    content = <DevicePage />;
  } else if (normalizedPath === "/wrapped") {
    // Private annual recap. Published snapshots have a separate anonymous reader.
    content = <WrappedPage />;
  } else if (gate === "landing") {
    content = hostedWeb ? <CommunityHome key={resolvedLocale} /> : <LandingPage signInUrl="/login" signUpUrl="/login" />;
    hasLandingFooter = true;
  } else {
    const pageNode = (<>
      {isDashboardDefaultPath && cloudAuthSignedIn && !publicMode && !mockEnabled && !screenshotMode && (
        <CliUpgradeNotice className="mx-auto w-full max-w-7xl px-4 pt-4 text-oai-gray-700 dark:text-oai-gray-300 sm:px-6" />
      )}
      {insforge.configurationError ? (
        <p role="alert" className="mx-auto w-full max-w-7xl px-4 py-4 text-sm leading-6 text-oai-gray-700 dark:text-oai-gray-300 sm:px-6">
          {copy("instance.configuration.invalid")}
        </p>
      ) : null}
      <PageComponent
        cloudNotice={isDashboardDefaultPath && !publicMode && cloudAuthSignedIn
          ? <CloudContextualPrompt userId={insforge.user?.id} panel="overview" /> : null}
        key={resolvedLocale}
        baseUrl={baseUrl}
        auth={authObject}
        signedIn={signedIn}
        sessionSoftExpired={sessionSoftExpired}
        signOut={() => (insforge.enabled ? insforge.signOut() : Promise.resolve())}
        publicMode={publicMode}
        publicToken={publicToken}
        userId={profileUserId}
        signInUrl="/login"
        signUpUrl="/login"
        onMainContentVisible={handleDashboardMainContentVisible}
      />
    </>);
    if (showSidebar) {
      content = (
        <AppLayout>
          {pageNode}
          {!isLocalMode && <footer className="px-4 py-6"><LegalLinks /></footer>}
        </AppLayout>
      );
    } else {
      const siteNav = visitorHome && !sitePage;
      content = siteNav ? (
        <>
          <PublicHeader active={isLeaderboardPath ? "leaderboard" : isSelfHostPath ? "selfhost" : ""} wide />
          {pageNode}
        </>
      ) : pageNode;
    }
  }

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <UpdatesProvider>
            <LoginModalProvider>
              <Suspense fallback={isLeaderboardPath || profileUserId ? <div aria-hidden className="min-h-screen" /> : null}>
                <SiteContext.Provider value={{ hosted: hostedWeb, signedIn: cloudAuthSignedIn, ...siteLocale }}>
                  {content}
                </SiteContext.Provider>
              </Suspense>
              {!isLocalMode && !showSidebar && !sitePage && !hasLandingFooter && (
                <footer className="px-4 py-6"><LegalLinks /></footer>
              )}
              <Suspense fallback={null}>
                {hostedWeb && !["/login","/reset-password","/device","/auth/callback","/auth/native-callback"].includes(normalizedPath) && <WebDesk />}
                {showSidebar ? <CommandPalette /> : null}
                <InstanceSwitchSignIn />
                <LoginModal />
                <UpdatesDialog />
                <Analytics />
                <SpeedInsights />
              </Suspense>
            </LoginModalProvider>
          </UpdatesProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
