import React, { useMemo } from "react";
import { ExternalLink } from "lucide-react";
import { copy, getCopyLocale } from "../../lib/copy";
import { roadmap } from "../../lib/roadmap";
import { REPO_URL } from "../../lib/release-repo";
import { ReleaseNotes } from "../updates/ReleaseNotes.jsx";
import { SectionCard } from "./Controls.jsx";

// The fourth page of About: what the next version will hold, read from the
// roadmap the build carries, so it is there offline and says what the
// maintainer committed to. The words are the file's own; the page only
// titles the two sections and links to the file.

const TEXT_CLASS = "text-oai-gray-500 dark:text-oai-gray-400";
const LINK_CLASS =
  "inline-flex shrink-0 items-center gap-1 text-xs font-medium underline-offset-2 hover:underline";

export function RoadmapPage() {
  const locale = getCopyLocale();
  const plan = useMemo(() => {
    return roadmap(locale);
  }, [locale]);

  if (!plan) {
    return (
      <SectionCard title={copy("settings.about.view.roadmap")}>
        <p className={`py-3 text-sm ${TEXT_CLASS}`}>{copy("settings.roadmap.unavailable")}</p>
      </SectionCard>
    );
  }

  return (
    <div className="space-y-4">
      <SectionCard
        title={copy("settings.roadmap.next", { version: plan.version })}
        action={(
          <a href={`${REPO_URL}/blob/main/ROADMAP.md`} target="_blank" rel="noopener noreferrer" className={`${LINK_CLASS} ${TEXT_CLASS}`}>
            {copy("settings.roadmap.link")}
            <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        )}
      >
        <div className="py-2 text-sm leading-6">
          <ReleaseNotes markdown={plan.body} />
        </div>
      </SectionCard>
      {plan.later && (
        <SectionCard title={copy("settings.roadmap.later")}>
          <div className="py-2 text-sm leading-6">
            <ReleaseNotes markdown={plan.later} />
          </div>
        </SectionCard>
      )}
    </div>
  );
}
