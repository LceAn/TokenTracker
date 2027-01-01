import React, { useEffect, useState } from "react";
import { ExternalLink, Globe, Scale } from "lucide-react";
import { copy } from "../../lib/copy";
import { useUpdates } from "../../contexts/UpdatesContext.jsx";
import { SectionCard, SettingsRow } from "./Controls.jsx";
import { FeatureGuide } from "./FeatureGuide.jsx";
import { PullRequestsPage } from "./PullRequestsPage.jsx";
import { RoadmapPage } from "./RoadmapPage.jsx";
import { UpdatesSettings } from "./UpdatesSettings.jsx";
import { SectionTabs } from "./SectionTabs.jsx";
import { useSectionView } from "../../hooks/use-section-view.js";
import { Button } from "../../ui/components/Button.jsx";
import { RELEASE_REPO, REPO_URL, UPSTREAM_REPO_URL } from "../../lib/release-repo";

const UPSTREAM_URL = UPSTREAM_REPO_URL;
const PROJECT_URL = "https://token.lcean.com";
const CONTRIBUTORS_ENDPOINT = `https://api.github.com/repos/${RELEASE_REPO}/contributors?per_page=100`;
// The list is a thank-you, not a directory. The fork's history carries every
// upstream commit, so the full list is long and mostly the original project's.
const MAX_CONTRIBUTORS = 15;

// About has five pages, each reachable by its own `view=` value: what this is,
// how it takes updates and what the newer releases hold, how the three ways to
// run it compare, what was proposed upstream, and what the next version will
// hold.
const ABOUT_VIEW = "about";
const UPDATES_VIEW = "updates";
const FEATURES_VIEW = "features";
const PULLS_VIEW = "pulls";
const ROADMAP_VIEW = "roadmap";
const VIEWS = [ABOUT_VIEW, UPDATES_VIEW, FEATURES_VIEW, PULLS_VIEW, ROADMAP_VIEW];
const VIEW_OPTIONS = [
  { id: ABOUT_VIEW, label: "settings.about.view.about" },
  { id: UPDATES_VIEW, label: "settings.about.view.updates" },
  { id: FEATURES_VIEW, label: "settings.about.view.features" },
  { id: PULLS_VIEW, label: "settings.about.view.pulls" },
  { id: ROADMAP_VIEW, label: "settings.about.view.roadmap" },
];

const LINK_CLASS =
  "inline-flex items-center gap-1.5 text-sm font-medium text-oai-gray-600 underline-offset-2 transition-colors hover:text-oai-black hover:underline dark:text-oai-gray-400 dark:hover:text-white";

/**
 * About this fork, in pages chosen at the top: what it is, the original
 * project it builds on and the people who build it; its updates and the
 * releases after this one; the feature guide; and the record of what was
 * proposed upstream and what comes next.
 * Static information only — the contributors fall back to a plain GitHub
 * link. Sections stay mounted while hidden, so the GitHub requests are gated
 * on `active` to keep other Settings pages from firing them.
 */
export function AboutSection({ active = true } = {}) {
  const version = import.meta.env.VITE_APP_VERSION;
  // The number the original project is on, which this fork carries inside it.
  const upstreamVersion = import.meta.env.VITE_UPSTREAM_VERSION;
  const updates = useUpdates();
  const { view, selectView } = useSectionView(VIEWS);
  const showAbout = view === ABOUT_VIEW;
  const showUpdates = view === UPDATES_VIEW;
  const showFeatures = view === FEATURES_VIEW;
  const showPulls = view === PULLS_VIEW;
  const showRoadmap = view === ROADMAP_VIEW;
  return (
    <div className="space-y-4">
      <SectionTabs
        ariaLabel="settings.about.view.label"
        options={VIEW_OPTIONS}
        value={view}
        onChange={selectView}
      />
      {showAbout && (
        <>
          <SectionCard title={copy("settings.section.about")}>
            <div className="flex items-center gap-4 py-4">
              <img src="/brand-mark.svg" alt="" width="58" height="58" className="shrink-0 drop-shadow-sm" />
              <div className="min-w-0">
                <h3 className="text-lg tracking-tight font-semibold">{copy("shared.app_name")}</h3>
                <p className="mt-1 text-sm leading-6 text-oai-gray-700 dark:text-oai-gray-300">
                  {copy("settings.about.intro.body")}
                </p>
              </div>
            </div>
            <SettingsRow
              label={copy("settings.about.intro.version")}
              control={
                <span className="text-sm font-medium tabular-nums text-oai-gray-700 dark:text-oai-gray-300">
                  {version}
                </span>
              }
            />
            <SettingsRow
              label={copy("updates.title")}
              hint={updates.update ? copy("updates.available", { version: updates.update.tag }) : copy("updates.about.hint")}
              control={
                <Button size="sm" variant="secondary" className="gap-1.5" onClick={() => selectView(UPDATES_VIEW)}>
                  <span>{copy("updates.open")}</span>
                </Button>
              }
            />
            <SettingsRow
              label={copy("settings.about.intro.license")}
              control={
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-oai-gray-700 dark:text-oai-gray-300">
                  <Scale className="h-3.5 w-3.5 text-oai-gray-400" aria-hidden />
                  {copy("settings.about.intro.licenseMit")}
                </span>
              }
            />
            <SettingsRow
              label={copy("settings.about.intro.links")}
              control={
                <span className="flex items-center gap-4">
                  <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                    <GithubMark />
                    {copy("settings.about.intro.github")}
                  </a>
                  <a href={PROJECT_URL} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                    <Globe className="h-3.5 w-3.5 text-oai-gray-400" aria-hidden />
                    {copy("settings.about.intro.website")}
                  </a>
                </span>
              }
            />
            <SettingsRow
              label={copy("settings.about.intro.upstream")}
              control={
                <a
                  href={UPSTREAM_URL} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}
                  title={upstreamVersion && upstreamVersion !== version
                    ? copy("settings.about.intro.upstreamVersion", { version: upstreamVersion })
                    : undefined}
                >
                  <GithubMark />
                  {copy("settings.about.intro.upstreamLink")}
                </a>
              }
            />
          </SectionCard>
          <ContributorsCard active={active} />
        </>
      )}
      {showUpdates && <UpdatesSettings />}
      {showFeatures && <FeatureGuide />}
      {showPulls && <PullRequestsPage active={active} />}
      {showRoadmap && <RoadmapPage />}
    </div>
  );
}

function GithubMark() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-oai-gray-400" aria-hidden>
      <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
    </svg>
  );
}

const IDLE = { status: "idle" };

function useContributors(active) {
  const [state, setState] = useState(IDLE);
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    let cancelled = false;
    setState({ status: "loading" });
    fetch(CONTRIBUTORS_ENDPOINT, { headers: { Accept: "application/vnd.github+json" } })
      .then((response) =>
        response.ok
          ? response.json()
          : Promise.reject(new Error(`GitHub API ${response.status}`)),
      )
      .then((entries) => {
        if (cancelled || !Array.isArray(entries)) return;
        const contributors = entries
          .filter((entry) => entry && typeof entry.login === "string" && entry.type !== "Bot")
          .map((entry) => ({
            login: entry.login,
            profileUrl: entry.html_url,
            avatarUrl: entry.avatar_url,
            contributions: typeof entry.contributions === "number" ? entry.contributions : 0,
          }))
          // Most contributions first; the API's order is not guaranteed.
          .sort((a, b) => b.contributions - a.contributions || a.login.localeCompare(b.login));
        if (!cancelled) {
          setState({
            status: "ready",
            contributors: contributors.slice(0, MAX_CONTRIBUTORS),
            truncated: contributors.length > MAX_CONTRIBUTORS,
          });
        }
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [active]);
  return state;
}

function ContributorsCard({ active }) {
  const { status, contributors, truncated } = useContributors(active);
  return (
    <SectionCard
      title={copy("settings.about.contributors.title")}
      subtitle={copy("settings.about.contributors.subtitle")}
      action={
        <a
          href={`${REPO_URL}/graphs/contributors`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-oai-gray-500 underline-offset-2 transition-colors hover:text-oai-black hover:underline dark:text-oai-gray-400 dark:hover:text-white"
        >
          {copy("settings.about.contributors.viewAll")}
          <ExternalLink className="h-3 w-3" aria-hidden />
        </a>
      }
    >
      {status === "loading" || status === "idle" ? (
        <p role="status" className="py-3 text-sm text-oai-gray-500 dark:text-oai-gray-400">
          {copy("settings.about.contributors.loading")}
        </p>
      ) : null}
      {status === "error" ? (
        <p role="alert" className="py-3 text-sm text-oai-gray-500 dark:text-oai-gray-400">
          {copy("settings.about.contributors.error")}
        </p>
      ) : null}
      {status === "ready" && contributors.length === 0 ? (
        <p className="py-3 text-sm text-oai-gray-500 dark:text-oai-gray-400">
          {copy("settings.about.contributors.error")}
        </p>
      ) : null}
      {status === "ready" && contributors.length > 0 ? (
        <ul className="flex flex-wrap gap-2 py-3">
          {contributors.map((contributor) => (
            <li key={contributor.login}>
              <a
                href={contributor.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={copy("settings.about.contributors.itemTitle", {
                  contributor: contributor.login,
                  contributions: contributor.contributions,
                })}
                className="inline-flex max-w-full items-center gap-2 rounded-full border border-oai-gray-200 bg-oai-gray-50 py-1 pl-1 pr-3 transition-colors hover:border-oai-gray-300 hover:bg-oai-gray-100 dark:border-oai-gray-800 dark:bg-oai-gray-900 dark:hover:border-oai-gray-700 dark:hover:bg-oai-gray-800"
              >
                {contributor.avatarUrl ? (
                  <img
                    src={contributor.avatarUrl}
                    alt=""
                    loading="lazy"
                    className="h-6 w-6 shrink-0 rounded-full"
                  />
                ) : null}
                <span className="truncate text-xs font-medium text-oai-gray-700 dark:text-oai-gray-300">
                  {contributor.login}
                </span>
                <span className="shrink-0 text-[11px] tabular-nums text-oai-gray-500 dark:text-oai-gray-400">
                  {contributor.contributions}
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {status === "ready" && truncated ? (
        <p className="pb-3 text-xs text-oai-gray-500 dark:text-oai-gray-400">
          {copy("settings.about.contributors.topNote", { count: MAX_CONTRIBUTORS })}
        </p>
      ) : null}
    </SectionCard>
  );
}
