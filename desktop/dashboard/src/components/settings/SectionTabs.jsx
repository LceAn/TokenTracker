import React, { useLayoutEffect, useRef, useState } from "react";
import { List } from "lucide-react";
import { copy } from "../../lib/copy";
import { SegmentedControl } from "../../ui/components/SegmentedControl.jsx";

/**
 * The sub-pages of a Settings section, chosen at the top of the section. Each
 * option names a copy key for its label, so the tabs follow the interface
 * language; the selected one is kept in the address by `useSectionView`.
 *
 * @param {string} ariaLabel - copy key naming the group of tabs.
 * @param {Array<{id: string, label: string}>} options - the views, each with
 *   the copy key of its label.
 * @param {string} value - the view shown.
 * @param {(id: string) => void} onChange
 */
export function SectionTabs({ ariaLabel, options, value, onChange, className }) {
  const strip = useRef(null);
  const [overflow, setOverflow] = useState(false);
  const pages = options.map((option) => ({ id: option.id, label: copy(option.label) }));
  const label = copy(ariaLabel);
  const allPages = copy("settings.nav.all_tabs", { section: label });

  useLayoutEffect(() => {
    const row = strip.current;
    const bar = row.parentElement;
    const track = row.querySelector('[role="tablist"]');
    if (!track) return;

    function showEdges() {
      row.toggleAttribute("data-more-left", 1 < row.scrollLeft);
      row.toggleAttribute("data-more-right", row.scrollLeft + row.clientWidth + 1 < row.scrollWidth);
    }

    function measure() {
      if (!bar.clientWidth) return;
      // Compare the intrinsic tab list with the whole bar. The space taken
      // by the picker itself must not make it stay open after a resize.
      const style = getComputedStyle(bar);
      const available = bar.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
      // Glass controls can cap the painted track at the viewport width
      // even while the individual buttons have a larger intrinsic width.
      setOverflow(available + 1 < Math.max(track.scrollWidth, track.offsetWidth));
      const selected = row.querySelector('[aria-selected="true"]');
      if (selected && row.scrollWidth > row.clientWidth) {
        const bounds = row.getBoundingClientRect();
        const tab = selected.getBoundingClientRect();
        const inset = Math.min(18, Math.max(0, (row.clientWidth - selected.offsetWidth) / 2));
        if (tab.left < bounds.left + inset) row.scrollLeft = Math.max(0, row.scrollLeft + tab.left - bounds.left - inset);
        else if (tab.right > bounds.right - inset) row.scrollLeft += tab.right - bounds.right + inset;
      }
      showEdges();
    }

    measure();
    row.addEventListener("scroll", showEdges, { passive: true });
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(bar);
    observer?.observe(row);
    observer?.observe(track);
    return () => {
      row.removeEventListener("scroll", showEdges);
      observer?.disconnect();
    };
  }, [value, overflow, label]);

  return (
    <div className="tt-settings-tabs">
      <div ref={strip} className="tt-settings-tab-strip">
        <SegmentedControl
          ariaLabel={label}
          options={pages}
          value={value}
          onChange={onChange}
          className={className}
        />
      </div>
      {overflow && (
        <span className="tt-settings-subpicker" title={allPages}>
          <List size={17} aria-hidden />
          <select aria-label={allPages} value={value} onChange={(event) => onChange(event.target.value)}>
            {pages.map((page) => <option key={page.id} value={page.id}>{page.label}</option>)}
          </select>
        </span>
      )}
    </div>
  );
}
