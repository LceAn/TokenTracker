import React, { useLayoutEffect, useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, ChevronUp, GripVertical } from "lucide-react";
import { limitProviderIconKey, limitProviderName } from "../hooks/use-limits-display-prefs.js";
import { copy } from "../lib/copy";
import { cn } from "../lib/cn";
import { ProviderIcon } from "../ui/dashboard/components/ProviderIcon.jsx";
import { SettingsFilter } from "./settings/SettingsFilter.jsx";
import { SegmentedControl, SettingsRow, ToggleSwitch } from "./settings/Controls.jsx";

const LIMITS_SETTINGS_ICON_CLASS = "shrink-0 text-oai-gray-900 dark:text-oai-gray-200";

function ProviderRow({ id, visible, onToggle, filtered, onUp, onDown }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id, disabled: filtered });
  const item = limitProviderName(id);
  const dragLabel = copy("settings.appearance.sidebar.drag", { item });

  const style = {
    transform: CSS.Transform.toString(transform) || undefined,
    transition,
    zIndex: isDragging ? 20 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-limit-provider={id}
      data-visible={visible}
      className={cn(
        "tt-limits-provider flex items-center gap-2 rounded-md py-1 select-none",
        isDragging && "relative bg-oai-gray-100 dark:bg-oai-gray-800",
      )}
    >
      {!filtered && (
        <button
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          type="button"
          className="tt-provider-grip touch-none cursor-grab active:cursor-grabbing"
          aria-label={dragLabel}
          title={dragLabel}
        >
          <GripVertical size={16} strokeWidth={1.75} aria-hidden />
        </button>
      )}

      {limitProviderIconKey(id) ? (
        <ProviderIcon
          provider={limitProviderIconKey(id)}
          size={18}
          className={cn("pointer-events-none", LIMITS_SETTINGS_ICON_CLASS)}
        />
      ) : null}

      <span className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">{item}</span>

      {!filtered && (
        <div className="tt-provider-moves flex shrink-0">
          <button type="button" disabled={!onUp} onClick={onUp}
            aria-label={copy("settings.appearance.sidebar.moveUp", { item })}>
            <ChevronUp size={15} aria-hidden />
          </button>
          <button type="button" disabled={!onDown} onClick={onDown}
            aria-label={copy("settings.appearance.sidebar.moveDown", { item })}>
            <ChevronDown size={15} aria-hidden />
          </button>
        </div>
      )}
      <div className="flex shrink-0 items-center">
        <ToggleSwitch
          checked={visible}
          onChange={onToggle}
          ariaLabel={`${copy("limits.settings.toggle_visible")}: ${item}`}
        />
      </div>
    </div>
  );
}

/**
 * Filter, reorder and choose which limit providers appear.
 * Renders bulk visibility controls and the row list; outer chrome is supplied by the
 * surrounding container (e.g. SettingsPage SectionCard).
 *
 * Reordering runs on @dnd-kit (pointer events), not HTML5 `draggable`: the
 * Windows app hosts the dashboard in a windowless WebView2
 * (CoreWebView2CompositionController / DirectComposition), which never wires up
 * the OLE drag loop, so native `dragstart` simply never fires there (issue 387).
 * Pointer events work in every host, and this matches the other reorder UIs
 * (SortableCard, SortableColumnHeader).
 *
 * `prefs` is the return value of `useLimitsDisplayPrefs()`.
 */
export function LimitsSettingsPanel({ prefs }) {
  const { order, visibility, toggle, setAllVisible, moveToward, moveUp, moveDown } = prefs;
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const search = useRef(null);
  const picker = useRef(null);
  const rows = useRef(null);
  const focusIndex = useRef(null);
  const enabled = order.filter((id) => visibility[id] !== false).length;
  const needle = normalized(query);
  const filtered = Boolean(needle) || status !== "all";
  const matches = order.filter((id) => {
    if (status === "visible" && visibility[id] === false) return false;
    if (status === "hidden" && visibility[id] !== false) return false;
    return !needle || normalized(id).includes(needle) || normalized(limitProviderName(id)).includes(needle);
  });
  const empty = matches.length === 0;
  const searchLabel = copy("settings.limits.filter.query");

  function clear() {
    setStatus("all");
    setQuery("");
    search.current?.focus();
  }

  // Moving a provider out of a filtered list should not strand a keyboard
  // user at the start of the page.
  useLayoutEffect(() => {
    if (focusIndex.current == null || !rows.current) return;
    const toggles = rows.current.querySelectorAll('[role="switch"]');
    const next = toggles[Math.min(focusIndex.current, toggles.length - 1)] || picker.current;
    next?.focus({ preventScroll: true });
    focusIndex.current = null;
  }, [visibility]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = ({ active, over }) => {
    if (!filtered && over && active.id !== over.id) moveToward(active.id, over.id);
  };

  return (
    <>
      <SettingsRow
        label={copy("limits.settings.bulk_visibility")}
        hint={
          <span role="status">
            {filtered
              ? copy("settings.limits.filter.matches", { count: matches.length, total: order.length })
              : copy("limits.settings.enabled_count", { enabled, total: order.length })}
          </span>
        }
        control={filtered ? (
          <button type="button" className="tt-provider-clear" onClick={clear}>
            {copy("settings.prices.clear")}
          </button>
        ) : (
          <SegmentedControl
            ariaLabel={copy("limits.settings.bulk_visibility")}
            options={[
              { value: "enabled", label: copy("limits.settings.enable_all") },
              { value: "disabled", label: copy("limits.settings.disable_all") },
            ]}
            value={enabled === order.length ? "enabled" : !enabled ? "disabled" : null}
            onChange={(value) => setAllVisible(value === "enabled")}
          />
        )}
      />
      <div data-settings-label={searchLabel} className="tt-provider-filter">
        <SettingsFilter inputRef={search} label={searchLabel} value={query} onChange={setQuery} />
        <select
          ref={picker}
          aria-label={copy("settings.limits.filter.status")}
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="all">{copy("settings.limits.filter.all", { count: order.length })}</option>
          <option value="visible">{copy("settings.limits.filter.visible", { count: enabled })}</option>
          <option value="hidden">{copy("settings.limits.filter.hidden", { count: order.length - enabled })}</option>
        </select>
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis]}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={matches} strategy={verticalListSortingStrategy}>
          <div ref={rows} className="tt-provider-list pb-2">
            {empty && <p className="py-4 text-center text-sm">{copy("settings.limits.filter.empty")}</p>}
            {matches.map((id, index) => (
              <ProviderRow
                key={id}
                id={id}
                filtered={filtered}
                visible={visibility[id] !== false}
                onToggle={() => {
                  if (status !== "all") focusIndex.current = index;
                  toggle(id);
                }}
                onUp={index ? () => moveUp(id) : null}
                onDown={index === matches.length - 1 ? null : () => moveDown(id)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </>
  );
}

function normalized(value) {
  return value.normalize("NFKC").toLowerCase().replace(/[\s_-]+/g, "");
}
