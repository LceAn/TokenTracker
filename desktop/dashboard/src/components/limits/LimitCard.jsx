// This fork: one provider's card on the Limits page's board. The bars and the
// reset times under them are the panel's own (LimitProfileWindows), so they
// read the same here as anywhere else; what is this file's is the heading —
// the icon, the name, the plan, and a dot that says whether the numbers are
// current — and the way to the details.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every block of
// markup here sits directly inside a function of its own.
import React from "react";
import { ChevronRight, GripVertical } from "lucide-react";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { limitProviderIconKey, limitProviderName } from "../../lib/limits-providers";
import { ProviderIcon } from "../../ui/dashboard/components/ProviderIcon.jsx";
import { LimitProfileWindows } from "../../ui/dashboard/components/UsageLimitsPanel.jsx";
import { urgencyLevel } from "./limits-board-model.js";

const DOT_CLASS = {
  unconnected: "bg-oai-gray-300 dark:bg-oai-gray-600",
  error: "bg-red-500",
  reauth: "bg-amber-500",
  cached: "bg-oai-gray-400 dark:bg-oai-gray-500",
  live: "bg-emerald-500",
};

// What the dot stands for, also its tooltip.
function statusLabel(connection) {
  if (connection === "unconnected") return copy("limits.status.not_connected");
  if (connection === "error") return copy("limits.board.status.error");
  if (connection === "reauth") return copy("limits.reauth.badge");
  if (connection === "cached") return copy("limits.label.antigravity_cached");
  return copy("limits.board.status.live");
}

function CardStatus({ connection }) {
  const label = statusLabel(connection);
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 text-[11px] text-oai-gray-500 dark:text-oai-gray-400"
      title={label}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", DOT_CLASS[connection] || DOT_CLASS.unconnected)} aria-hidden />
      {label}
    </span>
  );
}

function CardHandle({ name, listeners }) {
  return (
    <span
      {...listeners}
      className="-ml-1 inline-flex h-6 w-5 shrink-0 cursor-grab items-center justify-center rounded text-oai-gray-400 hover:text-oai-gray-700 active:cursor-grabbing dark:text-oai-gray-500 dark:hover:text-oai-gray-200"
      aria-label={copy("limits.board.drag_handle", { name })}
    >
      <GripVertical size={16} strokeWidth={1.75} aria-hidden />
    </span>
  );
}

function CardWindows({ id, data, mode, connection }) {
  if (connection === "unconnected") {
    return (
      <span className="block text-xs text-oai-gray-500 dark:text-oai-gray-400">
        {copy("limits.board.not_connected_body")}
      </span>
    );
  }
  if (connection === "error") {
    return <span className="block break-words text-xs text-red-500 dark:text-red-400">{data?.error}</span>;
  }
  return <LimitProfileWindows provider={id} data={data} mode={mode} />;
}

function CardFooter({ label }) {
  return (
    <span className="mt-auto flex items-center justify-end border-t border-oai-gray-100 px-4 py-2 dark:border-oai-gray-800 sm:px-5">
      <span className="inline-flex items-center gap-0.5 text-xs font-medium text-oai-gray-500 group-hover:text-oai-black dark:text-oai-gray-400 dark:group-hover:text-white">
        {label}
        <ChevronRight size={14} aria-hidden />
      </span>
    </span>
  );
}

/**
 * `sortable` is what @dnd-kit's useSortable gives back, only while the board
 * is being arranged; then the card is an article with a handle to drag it by,
 * and not a button. `labelWidth` is the measured width of the widest label
 * among its windows, when the board lines the bars up card by card.
 */
export function LimitCard({ id, data, mode, connection, urgency = null, onOpen = null, sortable = null, labelWidth = 0 }) {
  const name = limitProviderName(id);
  const iconKey = limitProviderIconKey(id);
  const unconnected = connection === "unconnected";
  const labelStyle = labelWidth > 0 ? { "--tt-limits-label-w": `${labelWidth}px` } : undefined;
  // A card whose numbers are not to be trusted is not marked as near its limit.
  const level = unconnected || connection === "error" ? null : urgencyLevel(urgency);
  const actionLabel = copy(unconnected ? "limits.board.how_to_connect" : "limits.board.details");
  const dataAttrs = { "data-limit-card": id, "data-connection": connection, "data-urgency": level || undefined };
  const urgencyClass = cn(
    level === "high" && "border-red-300 dark:border-red-500/50",
    level === "mid" && "border-amber-300 dark:border-amber-500/50",
  );
  const body = (
    <>
      <span className="flex min-w-0 items-center justify-between gap-2 px-4 pt-3.5 sm:px-5">
        <span className="flex min-w-0 items-center gap-2.5">
          {sortable ? <CardHandle name={name} listeners={sortable.listeners} /> : null}
          {iconKey ? (
            <ProviderIcon provider={iconKey} size={22} className="shrink-0 text-oai-gray-900 dark:text-oai-gray-200" />
          ) : null}
          <span className="truncate text-sm font-medium text-oai-black dark:text-oai-white">{name}</span>
          {data?.plan_label ? (
            <span className="shrink-0 rounded-full border border-oai-gray-200 px-2 py-0.5 text-[10px] font-medium text-oai-gray-500 dark:border-oai-gray-700 dark:text-oai-gray-400">
              {data.plan_label}
            </span>
          ) : null}
        </span>
        <CardStatus connection={connection} />
      </span>
      <span className="tt-limit-card__windows block px-4 py-3 sm:px-5">
        <CardWindows id={id} data={data} mode={mode} connection={connection} />
      </span>
      <CardFooter label={actionLabel} />
    </>
  );

  if (sortable) {
    return (
      <article
        ref={sortable.setNodeRef}
        style={{ ...sortable.style, ...labelStyle }}
        {...sortable.attributes}
        {...dataAttrs}
        className={cn(
          "tt-limit-card relative flex flex-col rounded-xl border text-left transition-colors select-none cursor-grab",
          "border-oai-gray-200 bg-white dark:border-oai-gray-800 dark:bg-oai-gray-900",
          urgencyClass,
          sortable.isDragging && "z-20 opacity-80",
        )}
      >
        {body}
      </article>
    );
  }

  // A div with a button's role, as the panel's own cards are: what it holds is
  // laid out in blocks, which a button element is not for.
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${name} · ${actionLabel}`}
      onClick={() => onOpen?.(id)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onOpen?.(id);
      }}
      {...dataAttrs}
      style={labelStyle}
      className={cn(
        "tt-limit-card group relative flex flex-col rounded-xl border text-left transition-colors cursor-pointer",
        "border-oai-gray-200 bg-white hover:border-oai-gray-300 dark:border-oai-gray-800 dark:bg-oai-gray-900 dark:hover:border-oai-gray-700",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500",
        urgencyClass,
      )}
    >
      {body}
    </div>
  );
}
