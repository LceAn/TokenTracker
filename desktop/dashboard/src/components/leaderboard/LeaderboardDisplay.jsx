import React, { useEffect, useRef } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Minimize2 } from "lucide-react";
import { copy, getCopyLocale } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { formatCompactNumber } from "../../lib/format";
import { TOOL_RANKING_PREVIEW_COUNT } from "../../lib/leaderboard-columns";
import { LeaderboardAvatar } from "../LeaderboardAvatar";
import { ProviderIcon } from "../../ui/dashboard/components/ProviderIcon";

const medals = ["text-amber-300", "text-slate-300", "text-orange-400"];

function Standings({ title, items, users = false, showBars = false }) {
  const best = Number(items[0]?.value);
  return (
    <section className="flex min-h-0 flex-col">
      <h3 className="mb-3 shrink-0 truncate text-lg font-semibold tracking-tight text-oai-gray-300 lg:mb-5 lg:text-2xl 2xl:text-3xl">{title}</h3>
      <ol className="grid min-h-0 flex-1 auto-rows-fr">
        {items.map(({ id, name, value, icon, rank }, index) => (
          <li key={id} className={cn("grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 border-t border-oai-gray-800 md:min-h-0 lg:gap-x-5",
            showBars && "gap-y-1 py-2")}>
            <span className={cn("min-w-6 text-xl font-bold tabular-nums lg:min-w-8 lg:text-3xl", medals[(rank ?? index + 1) - 1] ?? "text-oai-gray-500")}>
              {rank ?? index + 1}
            </span>
            <div className="flex min-w-0 items-center gap-3">
              {icon}
              <span className="truncate text-base font-medium lg:text-xl 2xl:text-3xl">{name}</span>
            </div>
            <span className="text-xl font-semibold tabular-nums tracking-tight lg:text-3xl 2xl:text-4xl">
              {users ? Number(value).toLocaleString(getCopyLocale()) : formatCompactNumber(value, { decimals: 2 })}
            </span>
            {showBars && (
              <div aria-hidden className="col-start-2 col-end-4 h-1 overflow-hidden rounded-full bg-oai-gray-900">
                <div className="h-full rounded-full bg-oai-gray-300" style={{ width: (best ? Number(value) / best * 100 : 0) + "%" }} />
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function LeaderboardDisplay({ entries, tools, metric, periodLabel, selectedTool, updated, error, loading, onClose, onRefresh }) {
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;
  useEffect(() => {
    const tick = window.setInterval(() => {
      if (!document.hidden) refresh.current();
    }, 60_000);
    return () => clearInterval(tick);
  }, []);

  const participants = (entries ?? []).filter(row => row && !row.is_ellipsis).slice(0, 10).map((row, index) => {
    const displayName = typeof row.display_name === "string" ? row.display_name.trim() : "";
    const name = !displayName || displayName.toLowerCase() === "anonymous"
      ? copy("leaderboard.anon_label") : displayName;
    return { id: row.user_id || index, rank: row.rank, name, value: row.total_tokens,
      icon: <LeaderboardAvatar size="md" displayName={name} avatarUrl={row.avatar_url} seed={row.user_id || row.rank} /> };
  });
  const leaders = tools.slice(0, TOOL_RANKING_PREVIEW_COUNT).map(tool => ({
    id: tool.source, rank: tool.rank, name: tool.label, value: tool[metric],
    icon: <ProviderIcon provider={tool.source} size={26} className="shrink-0" />,
  }));
  return (
    <Dialog.Root open onOpenChange={next => { if (!next) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Popup className="tt-board-display dark fixed inset-0 z-[120] flex h-dvh w-full flex-col overflow-y-auto bg-oai-gray-950 px-[5vw] py-[5vh] font-oai text-oai-white">
          <div className="mb-[5vh] flex items-center justify-between gap-3">
            <Dialog.Title className="flex items-center gap-2 min-w-0 truncate text-2xl font-semibold tracking-tight md:text-4xl 2xl:text-5xl">
              <img src="/brand-mark.svg" alt="" width="36" height="36" aria-hidden />
              <span className="truncate">{copy("leaderboard.title")}</span>
              <span className="text-oai-gray-400">· {periodLabel}</span>
            </Dialog.Title>
            <div className="flex shrink-0 items-center gap-4">
              {updated && <time className="hidden text-sm text-oai-gray-400 sm:inline" dateTime={updated.dateTime}>
                {copy("leaderboard.generated_at", { ts: updated.display })}
              </time>}
              <Dialog.Close className="grid size-11 place-items-center rounded-full bg-oai-gray-900 hover:bg-oai-gray-800"
                aria-label={copy("leaderboard.display.close")} title={copy("leaderboard.display.close")}><Minimize2 size={19} /></Dialog.Close>
            </div>
          </div>
          {error && <div role="status" className="mb-2 text-amber-300">{copy("leaderboard.display.stale")}</div>}
          <div className={cn("grid flex-1 gap-8 md:min-h-[32rem] md:grid-rows-1 md:gap-[6vw]", leaders.length && "md:grid-cols-2")}>
            {Boolean(leaders.length) && <Standings
              title={copy("leaderboard.tools.title") + " · " + (metric === "users" ? copy("leaderboard.tools.users") : copy("leaderboard.tools.tokens"))}
              items={leaders} users={metric === "users"} showBars />}
            {participants.length ? <Standings
              title={copy("leaderboard.tools.members") + " · " + (selectedTool?.label || copy("leaderboard.tools.tokens"))}
              items={participants} /> : <p>{loading ? copy("leaderboard.loading") : copy("leaderboard.empty")}</p>}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
