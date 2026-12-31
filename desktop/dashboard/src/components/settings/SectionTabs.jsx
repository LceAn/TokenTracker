import React, { useLayoutEffect, useRef } from "react";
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
  useLayoutEffect(() => {
    const row = strip.current;
    const selected = row.querySelector('[aria-selected="true"]');
    if (!selected || row.scrollWidth <= row.clientWidth) return;
    // Deep links and keyboard navigation should never scroll the whole page.
    const bounds = row.getBoundingClientRect();
    const tab = selected.getBoundingClientRect();
    if (tab.left < bounds.left) row.scrollLeft += tab.left - bounds.left;
    else if (tab.right > bounds.right) row.scrollLeft += tab.right - bounds.right;
  }, [value]);
  return (
    <div ref={strip} className="tt-settings-tabs flex max-w-full overflow-x-auto [scrollbar-width:thin]">
      <SegmentedControl
        ariaLabel={copy(ariaLabel)}
        options={options.map((option) => ({ id: option.id, label: copy(option.label) }))}
        value={value}
        onChange={onChange}
        className={className}
      />
    </div>
  );
}
