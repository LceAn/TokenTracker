import React from "react";
import { cn } from "../../../lib/cn";

// The face the dashboard gives a figure that stands on its own — tall, narrow
// and black — so that every number on a profile page has one look.
const FIGURE_FACE = {
  fontFamily: '"DIN Alternate-Bold", "DIN Alternate", "DIN Condensed-Bold", "Impact", -apple-system, sans-serif',
  fontWeight: 900,
};

/** A number as the profile pages set their figures. `title` is the number written out in full. */
export function ProfileFigure({ value, title, className }) {
  return (
    <div
      title={title}
      className={cn("font-black leading-none tabular-nums tracking-tight text-oai-black dark:text-white", className)}
      style={FIGURE_FACE}
    >
      {value}
    </div>
  );
}

/**
 * One card of a profile page: a title, a line of what is beside it on the
 * right, and the matter of the card under them. With `fill`, the matter is
 * given the room a taller card beside it leaves, as a chart takes.
 */
export function ProfileCard({ title, aside, className, fill = false, children, ...rest }) {
  return (
    <section
      {...rest}
      className={cn(
        "rounded-2xl bg-white ring-1 ring-oai-gray-200/80 shadow-oai-sm dark:bg-oai-gray-950 dark:ring-oai-gray-800/80",
        fill && "flex flex-col",
        className,
      )}
    >
      {title || aside ? (
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 pt-4 sm:px-6 sm:pt-5">
          {title ? <h2 className="text-[13px] font-semibold tracking-tight text-oai-gray-900 dark:text-white">{title}</h2> : null}
          {aside}
        </header>
      ) : null}
      <div className={cn("px-5 pb-5 pt-3 sm:px-6 sm:pb-6", fill && "flex flex-1 flex-col")}>{children}</div>
    </section>
  );
}
