import React, { useMemo, useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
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
import { ChevronDown, ChevronUp, GripVertical, Plus } from "lucide-react";
import { useLocale } from "../../hooks/useLocale.js";
import { isCommunityLayout, useSidebarLayout } from "../../hooks/use-sidebar-layout.js";
import { useSidebarNavPrefs } from "../../hooks/use-sidebar-nav-prefs.js";
import { ALWAYS_SHOWN, groupHeadTarget, groupSpaceTarget, isGroupTarget, readGroupTarget } from "../../lib/sidebar-nav.js";
import { ACCOUNT_MENU_PAGE_IDS } from "../../lib/sidebar-account-menu.js";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { getNavGroups, isNavPageAvailable } from "../../ui/components/Sidebar.jsx";
import { Button } from "../../ui/components/Button.jsx";
import { SettingsRow, ToggleSwitch } from "./Controls.jsx";

// A mark at the edge of a page, or of a group, that says the dragged page lands there.
const INSERT_LINE = "pointer-events-none absolute inset-x-1 z-30 h-0.5 rounded-full bg-oai-brand-500";

// A group's heading, and the space of a group left empty, are targets while
// the pointer is on them; a page is the target by being the closest to the
// dragged one. Settling for the closest heading would leave a page dropped
// between two groups to chance, so those are not candidates for that.
function sidebarCollisionDetection(args) {
  const isZone = (container) => isGroupTarget(container.id);
  const within = pointerWithin({ ...args, droppableContainers: args.droppableContainers.filter(isZone) });
  if (within.length > 0) return within;
  return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((container) => !isZone(container)) });
}

// A group's heading takes a page dropped on it, and puts that page first.
function GroupHeading({ groupId, label }) {
  const { setNodeRef, isOver } = useDroppable({ id: groupHeadTarget(groupId) });
  return (
    <h3
      ref={setNodeRef}
      data-nav-group-head={groupId}
      className={cn(
        "relative px-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-oai-gray-500 dark:text-oai-gray-400",
        isOver && "text-oai-brand-600 dark:text-oai-brand-400",
      )}
    >
      {label}
      {isOver && <span aria-hidden data-nav-drop-line="bottom" className={cn(INSERT_LINE, "-bottom-px")} />}
    </h3>
  );
}

// A group with no pages has nothing to drop a page on, so its empty space
// takes the page itself.
function EmptyGroupSpace({ groupId }) {
  const { setNodeRef, isOver } = useDroppable({ id: groupSpaceTarget(groupId) });
  return (
    <div
      ref={setNodeRef}
      data-nav-group-space={groupId}
      className={cn(
        "rounded-md border border-dashed border-oai-gray-300 px-3 py-3 text-center text-xs text-oai-gray-500 dark:border-oai-gray-700 dark:text-oai-gray-400",
        isOver && "border-oai-brand-500 bg-oai-brand-50 dark:bg-oai-brand-950/30",
      )}
    >
      {copy("settings.appearance.sidebar.emptyGroup")}
    </div>
  );
}

function ArrowButton({ label, disabled, onClick, children }) {
  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      title={label}
      className="!h-7 !w-7 !p-0 text-oai-gray-500 hover:text-oai-black dark:text-oai-gray-400 dark:hover:text-white"
    >
      {children}
    </Button>
  );
}

/**
 * One page of the sidebar. The grip is the drag handle, and takes the
 * keyboard: space picks the page up, the arrows move it, space drops it. The
 * arrow buttons move it a step at a time, across group headings too, for
 * anyone who would rather not drag. A `fixed` page is always shown, so it
 * has no switch.
 *
 * `dragStyle` is set while the page is the one being dragged, and `dropEdge`
 * while another page is dragged over this one.
 */
function PageRow({ item, hidden, fixed, first, last, onShift, onToggle, dragStyle, dropEdge }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition } =
    useSortable({ id: item.id });
  const Icon = item.icon;
  const dragLabel = copy("settings.appearance.sidebar.drag", { item: item.label });
  return (
    <div
      ref={setNodeRef}
      style={dragStyle || { transform: CSS.Transform.toString(transform) || undefined, transition }}
      data-nav-page={item.id}
      className={cn(
        "relative flex select-none items-center gap-1 rounded-md py-1 pl-0.5 pr-1",
        dragStyle && "bg-oai-gray-100/90 shadow-sm dark:bg-oai-gray-800/90",
      )}
    >
      {dropEdge && (
        <span aria-hidden data-nav-drop-line={dropEdge} className={cn(INSERT_LINE, dropEdge === "top" ? "-top-0.5" : "-bottom-0.5")} />
      )}
      <button
        ref={setActivatorNodeRef}
        type="button"
        {...attributes}
        {...listeners}
        aria-label={dragLabel}
        title={dragLabel}
        className="flex h-8 w-7 shrink-0 touch-none cursor-grab items-center justify-center rounded text-oai-gray-400 hover:bg-oai-gray-100 hover:text-oai-gray-700 active:cursor-grabbing dark:text-oai-gray-500 dark:hover:bg-oai-gray-800 dark:hover:text-oai-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500"
      >
        <GripVertical className="h-4 w-4" strokeWidth={1.75} aria-hidden />
      </button>
      <Icon className="h-4 w-4 shrink-0 text-oai-gray-500 dark:text-oai-gray-400" aria-hidden />
      <span
        className={cn(
          "min-w-0 flex-1 break-words text-sm text-oai-gray-900 dark:text-oai-gray-200",
          hidden && "text-oai-gray-400 dark:text-oai-gray-500",
        )}
      >
        {item.label}
      </span>
      <div className="flex shrink-0 items-center gap-1">
        <ArrowButton
          label={copy("settings.appearance.sidebar.moveUp", { item: item.label })}
          disabled={first}
          onClick={() => onShift(-1)}
        >
          <ChevronUp className="h-3.5 w-3.5" aria-hidden />
        </ArrowButton>
        <ArrowButton
          label={copy("settings.appearance.sidebar.moveDown", { item: item.label })}
          disabled={last}
          onClick={() => onShift(1)}
        >
          <ChevronDown className="h-3.5 w-3.5" aria-hidden />
        </ArrowButton>
        {fixed ? (
          <span
            className="w-12 shrink-0 whitespace-nowrap text-center text-[11px] text-oai-gray-400 dark:text-oai-gray-500"
            title={copy("settings.appearance.sidebar.alwaysShownHint")}
          >
            {copy("settings.appearance.sidebar.alwaysShown")}
          </span>
        ) : (
          <ToggleSwitch
            checked={!hidden}
            onChange={() => onToggle(hidden)}
            ariaLabel={copy("settings.appearance.sidebar.showItem", { item: item.label })}
          />
        )}
      </div>
    </div>
  );
}

/**
 * The sidebar's pages as a list to edit: every page this build can open,
 * hidden ones included, under the headings they are listed in — but for the
 * pages that stand in the account's menu in the community edition's layout,
 * which the sidebar does not list either. The sidebar beside the settings
 * follows each change at once.
 *
 * Dragging runs on @dnd-kit's pointer events rather than HTML5 `draggable`,
 * which the Windows app's WebView2 never fires (see LimitsSettingsPanel).
 */
export function SidebarNavManager() {
  const { resolvedLocale } = useLocale();
  const [layout] = useSidebarLayout();
  const summary = useRef(null);
  // In the community edition's layouts the account's pages are in the menu of
  // the account at the bottom of the sidebar: this list leaves them out, as
  // the sidebar does, and the arrows step over them.
  const omit = isCommunityLayout(layout) ? ACCOUNT_MENU_PAGE_IDS : undefined;
  // copy() is read in there, so the pages are asked for again when the language changes.
  const defaults = useMemo(() => getNavGroups(), [resolvedLocale]);
  const { prefs, modified, dropItem, shiftItem, setHidden, reset } = useSidebarNavPrefs(defaults, { omit });

  const lookup = useMemo(() => ({
    pages: new Map(defaults.flatMap((group) => group.items.map((item) => [item.id, item]))),
    labels: new Map(defaults.map((group) => [group.id, group.label])),
  }), [defaults]);

  const groups = useMemo(
    () => prefs.groups.flatMap((group) => {
      // A page this build cannot open, or one that stands in the account's menu, is in neither the sidebar nor this list.
      const items = group.items
        .map((id) => lookup.pages.get(id))
        .filter((item) => item && isNavPageAvailable(item) && !omit?.has(item.id));
      // A group every page of which stands in the menu is not in the sidebar either, and is no place to drop a page.
      if (omit && items.length === 0 && group.items.every((id) => omit.has(id))) return [];
      return [{ id: group.id, label: lookup.labels.get(group.id), items, ids: items.map((item) => item.id) }];
    }),
    [lookup, prefs, omit],
  );
  // The pages from top to bottom, headings notwithstanding: what the arrows move along.
  const order = groups.flatMap((group) => group.ids);
  const hiddenItems = groups.flatMap((group) => group.items.filter((item) => prefs.hidden.includes(item.id)));
  const hasHidden = hiddenItems.length > 0;
  const visibility = copy("settings.appearance.sidebar.shown_count", {
    visible: order.length - hiddenItems.length, total: order.length,
  });

  // The page being dragged: which, where it is over, and how far down the
  // pointer has carried it.
  const [drag, setDrag] = useState(null);

  const handleDragStart = ({ active, activatorEvent }) => {
    setDrag({ id: active.id, over: active.id, offset: 0, keyboard: activatorEvent?.type === "keydown" });
  };
  const handleDragOver = ({ active, over, delta }) => {
    setDrag((current) => (current && current.id === active.id
      ? { ...current, over: over?.id ?? null, offset: delta?.y ?? current.offset }
      : current));
  };
  const handleDragMove = ({ delta }) => {
    setDrag((current) => (current ? { ...current, offset: delta.y } : current));
  };
  const handleDragEnd = ({ active, over }) => {
    setDrag(null);
    if (over) dropItem(active.id, over.id);
  };
  const handleDragCancel = () => setDrag(null);

  // The library moves a dragged row with the pointer only while the row it is
  // over belongs to the same group, since each group is a list of its own;
  // over another group it would leave the row at its place. So the row is put
  // where the pointer is here, along the list only.
  const dragStyle = useMemo(() => (drag ? {
    transform: `translate3d(0, ${drag.offset}px, 0)`,
    transition: drag.keyboard ? "transform 200ms ease" : "none",
    zIndex: 20,
  } : null), [drag]);

  const dropTarget = drag ? readGroupTarget(drag.over) : null;
  // Under the page it is over when it comes from above, over it when from below.
  const dropEdge = useMemo(() => {
    if (!drag || !drag.over || drag.over === drag.id || dropTarget) return null;
    return order.indexOf(drag.id) < order.indexOf(drag.over) ? "bottom" : "top";
  }, [drag, dropTarget, order]);

  // What a screen reader is told, in the reader's language rather than the
  // library's English, and by name rather than by id.
  const accessibility = useMemo(() => {
    const nameOf = (id) => {
      const target = readGroupTarget(id);
      if (target) return lookup.labels.get(target.groupId) || "";
      return lookup.pages.get(String(id))?.label || "";
    };
    return {
      screenReaderInstructions: { draggable: copy("settings.appearance.sidebar.srInstructions") },
      announcements: {
        onDragStart: ({ active }) => copy("settings.appearance.sidebar.srPickedUp", { item: nameOf(active.id) }),
        onDragOver: ({ active, over }) => (over
          ? copy("settings.appearance.sidebar.srOver", { item: nameOf(active.id), target: nameOf(over.id) })
          : copy("settings.appearance.sidebar.srOverNone", { item: nameOf(active.id) })),
        onDragEnd: ({ active, over }) => (over
          ? copy("settings.appearance.sidebar.srDroppedOver", { item: nameOf(active.id), target: nameOf(over.id) })
          : copy("settings.appearance.sidebar.srDropped", { item: nameOf(active.id) })),
        onDragCancel: ({ active }) => copy("settings.appearance.sidebar.srCancelled", { item: nameOf(active.id) }),
      },
    };
  }, [lookup, resolvedLocale]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  return (
    <>
      {omit ? (
        <p className="mb-2 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">{copy("settings.appearance.sidebar.accountMenuHint")}</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 py-2.5 text-xs">
        <span role="status" ref={summary} tabIndex={-1} className="mr-auto font-medium tabular-nums">{visibility}</span>
        {hasHidden && (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="text-oai-gray-500 dark:text-oai-gray-400">{copy("settings.appearance.sidebar.hidden_items")}</span>
            {hiddenItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className="tt-restore-nav inline-flex min-h-8 items-center gap-1 rounded-full px-2.5"
                aria-label={copy("settings.appearance.sidebar.showItem", { item: item.label })}
                onClick={() => {
                  setHidden(item.id, false);
                  summary.current?.focus({ preventScroll: true });
                }}
              >
                <Plus size={14} aria-hidden />
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={sidebarCollisionDetection}
        modifiers={[restrictToVerticalAxis]}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragMove={handleDragMove}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
        accessibility={accessibility}
      >
        {groups.map((group, index) => {
          // A page dropped on the heading goes to the top of the group.
          const taking = dropTarget?.edge === "start" && dropTarget.groupId === group.id;
          return (
            <div
              key={group.id}
              role="group"
              aria-label={group.label}
              data-nav-group={group.id}
              className={cn(
                "rounded-md py-2 transition-colors",
                index > 0 && "border-t border-oai-gray-200/70 dark:border-oai-gray-800/70",
                taking && "bg-oai-brand-50 dark:bg-oai-brand-950/30",
              )}
            >
              <GroupHeading groupId={group.id} label={group.label} />
              {group.items.length ? (
                <SortableContext items={group.ids} strategy={verticalListSortingStrategy}>
                  <div className="flex flex-col">
                    {group.items.map((item) => {
                      const at = order.indexOf(item.id);
                      return (
                        <PageRow
                          key={item.id}
                          item={item}
                          hidden={prefs.hidden.includes(item.id)}
                          fixed={item.id === ALWAYS_SHOWN}
                          first={at === 0}
                          last={at === order.length - 1}
                          onShift={(step) => shiftItem(item.id, step)}
                          onToggle={(visible) => setHidden(item.id, !visible)}
                          dragStyle={drag?.id === item.id ? dragStyle : null}
                          dropEdge={drag?.over === item.id ? dropEdge : null}
                        />
                      );
                    })}
                  </div>
                </SortableContext>
              ) : (
                <EmptyGroupSpace groupId={group.id} />
              )}
            </div>
          );
        })}
      </DndContext>
      <SettingsRow
        label={copy("settings.appearance.sidebar.reset")}
        hint={copy("settings.appearance.sidebar.resetHint")}
        control={
          <Button size="sm" variant="secondary" disabled={!modified} onClick={reset}>
            {copy("settings.appearance.sidebar.reset")}
          </Button>
        }
      />
    </>
  );
}
