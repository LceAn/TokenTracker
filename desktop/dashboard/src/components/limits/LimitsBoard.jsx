// This fork: the Limits page's board — the providers that are connected as
// cards in a grid or in one column, the ones that are not a click away, and
// the order and the look of it chosen on the page. What a card holds is the
// panel's own drawing; what this file adds is the arrangement around it.
//
// Reordering runs on @dnd-kit (pointer events) for the reason the Settings
// page's list gives: the Windows app's WebView2 never fires native dragstart.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Dialog } from "@base-ui/react/dialog";
import { Popover } from "@base-ui/react/popover";
import { Check, Gauge, LayoutGrid, MoveVertical, X } from "lucide-react";
import { Control } from "../../ui/components/GlassControls.jsx";
import { copy, getCopyLocale } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { LIMIT_PROVIDER_IDS, limitProviderName } from "../../lib/limits-providers";
import { LIMIT_DISPLAY_MODES } from "../../hooks/use-limits-display-prefs.js";
import { useLimitsLayoutPrefs, LIMITS_DENSITIES, LIMITS_LAYOUTS } from "../../hooks/use-limits-layout-prefs.js";
import { SegmentedControl } from "../settings/Controls.jsx";
import { renderProviderGroup } from "../../ui/dashboard/components/UsageLimitsPanel.jsx";
import { LimitCard } from "./LimitCard.jsx";
import { buildBoardRows, providerUrgency, LIMITS_BOARD_SORTS } from "./limits-board-model.js";
import "./limits-board.css";

const DATA_BY_ID_KEYS = [
  "claude", "codex", "cursor", "gemini", "kimi", "kiro", "grok", "antigravity", "copilot", "zcode",
  "opencodeGo", "commandCode", "qoder", "qoderCn", "codingPlan", "agentPlan", "devin", "workbuddy",
  "workbuddyAi", "deepseek", "muse", "doubao", "customCredits",
];

/** The variable the panel's rows read their label column from. */
function labelVar(width) {
  return width > 0 ? { "--tt-limits-label-w": `${width}px` } : undefined;
}

/**
 * The width of the widest window label, so the bars start at the same place —
 * the same measure the panel takes. Measured twice: across the whole board,
 * which the one column uses, and inside each card, which the grid uses (there
 * the cards sit side by side, and a short label should not leave a gap for a
 * long one in another card).
 */
function useLabelWidths(containerRef) {
  const empty = () => ({ board: 0, byId: {} });
  const [widths, setWidths] = useState(empty);
  useLayoutEffect(() => {
    const root = containerRef.current;
    if (!root) {
      setWidths((prev) => (prev.board === 0 ? prev : empty()));
      return undefined;
    }
    const labels = [...root.querySelectorAll("[data-limit-label]")]
      .filter((label) => label.closest("[data-limit-label-group]") === root);
    let board = 0;
    const byId = {};
    let ctx = null;
    if (labels.length > 0) {
      try {
        ctx = document.createElement("canvas").getContext("2d");
      } catch (_error) {
        ctx = null;
      }
    }
    if (ctx) {
      const style = window.getComputedStyle(labels[0]);
      ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      for (const element of labels) {
        const width = Math.ceil(ctx.measureText(element.textContent).width);
        board = Math.max(board, width);
        const card = element.closest("[data-limit-card]");
        if (card) byId[card.dataset.limitCard] = Math.max(byId[card.dataset.limitCard] || 0, width);
      }
    }
    setWidths((prev) => {
      const same = prev.board === board
        && Object.keys(prev.byId).length === Object.keys(byId).length
        && Object.entries(byId).every(([id, width]) => prev.byId[id] === width);
      return same ? prev : { board, byId };
    });
    return undefined;
  });
  return widths;
}

function SortableLimitCard({ id, ...props }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <LimitCard
      id={id}
      {...props}
      sortable={{
        attributes,
        listeners,
        setNodeRef,
        isDragging,
        style: {
          transform: CSS.Transform.toString(transform) || undefined,
          transition,
        },
      }}
    />
  );
}

/** A provider's group — the panel's own, with every hint and key field — on its own. */
function ProviderLimitDialog({ row, mode, labelWidth, onKeySaved, onClose }) {
  const [now, setNow] = useState(() => Date.now());
  // The dialog stays mounted while it closes; the last provider stays with it.
  const lastRowRef = useRef(row);
  if (row) lastRowRef.current = row;
  const shown = row || lastRowRef.current;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  return (
    <Dialog.Root open={Boolean(row)} onOpenChange={(next) => { if (!next) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-[2px] transition-opacity duration-200 ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Viewport className="fixed inset-0 z-[101] flex items-start justify-center overflow-y-auto p-4 sm:p-6">
          <Dialog.Popup
            className="relative w-full max-w-2xl rounded-2xl bg-white p-4 shadow-xl ring-1 ring-oai-gray-200 dark:bg-oai-gray-900 dark:ring-oai-gray-800"
            style={labelVar(labelWidth)}
          >
            <Dialog.Title className="sr-only">{shown ? limitProviderName(shown.id) : ""}</Dialog.Title>
            <Dialog.Description className="sr-only">{copy("limits.board.dialog_description")}</Dialog.Description>
            <Dialog.Close
              render={<Control />}
              aria-label={copy("limits.board.close")}
              title={copy("limits.board.close")}
              className="absolute right-3 top-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg text-oai-gray-500 transition-colors hover:bg-oai-gray-100 hover:text-oai-black dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500"
            >
              <X className="h-4 w-4" aria-hidden />
            </Dialog.Close>
            {shown ? (
              <div data-limit-label-group="">
                {renderProviderGroup(
                  shown.id,
                  shown.data,
                  mode,
                  true,
                  () => {},
                  shown.subscription,
                  now,
                  onKeySaved,
                )}
              </div>
            ) : null}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Field({ label, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-oai-gray-500 dark:text-oai-gray-400">{label}</span>
      {children}
    </div>
  );
}

/**
 * The board takes what the panel takes. `onMove(sourceId, targetId)` puts a
 * provider in another place of the saved order (useLimitsDisplayPrefs'
 * moveToward).
 */
export function LimitsBoard({
  order,
  visibility,
  displayMode,
  subscriptions = [],
  showSubscriptions = true,
  onProviderKeySaved = null,
  onMove = null,
  // Set when nothing could be read at all, so no row says a provider is not
  // connected, which is not the same thing.
  loadError = null,
  onRetry = null,
  ...providerData
}) {
  const layout = useLimitsLayoutPrefs();
  const [showUnconnected, setShowUnconnected] = useState(false);
  const [arranging, setArranging] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openedId, setOpenedId] = useState(null);
  const containerRef = useRef(null);
  const labelWidths = useLabelWidths(containerRef);
  const locale = getCopyLocale();

  // Twenty-odd rows sorted in place: cheaper to work out again than to keep.
  const dataById = Object.fromEntries(DATA_BY_ID_KEYS.map((key) => [key, providerData[key]]));
  const effectiveOrder = [...new Set(Array.isArray(order) && order.length > 0 ? order : LIMIT_PROVIDER_IDS)];
  const effectiveMode = displayMode === LIMIT_DISPLAY_MODES.REMAINING
    ? LIMIT_DISPLAY_MODES.REMAINING
    : LIMIT_DISPLAY_MODES.USED;
  const arrangingNow = arranging && typeof onMove === "function";

  const board = buildBoardRows({
    order: effectiveOrder,
    dataById,
    visibility,
    subscriptions,
    showSubscriptions,
    hideUnconnected: layout.hideUnconnected,
    // Arranging moves everything that is on the page, in the saved order.
    showUnconnected: arrangingNow || showUnconnected,
    sort: arrangingNow ? "order" : layout.sort,
    nameOf: limitProviderName,
    locale,
  });
  const { rows, connectedCount, unconnectedCount } = board;
  const byId = new Map(rows.map((row) => [row.id, row]));
  const openedRow = openedId ? byId.get(openedId) || null : null;

  // A new choice of the order ends the arranging, and so does a page that has nothing to move.
  useEffect(() => {
    if (!arrangingNow) return;
    if (rows.length < 2) setArranging(false);
  }, [arrangingNow, rows.length]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const handleDragEnd = useCallback(({ active, over }) => {
    if (over && active.id !== over.id) onMove?.(String(active.id), String(over.id));
  }, [onMove]);
  const openRow = useCallback((id) => setOpenedId(id), []);

  const gridClass = "tt-limits-grid";
  const gridData = {
    "data-layout": layout.layout,
    "data-density": layout.density,
  };
  // Side by side, each card lines its own bars up; in one column the whole
  // board does.
  const perCard = layout.layout === LIMITS_LAYOUTS.GRID;
  const gridStyle = perCard ? undefined : labelVar(labelWidths.board);

  const cards = (sortable) => rows.map((row) => {
    const props = {
      mode: effectiveMode,
      connection: row.connection,
      urgency: providerUrgency(row.id, row.data),
      labelWidth: perCard ? labelWidths.byId[row.id] || 0 : 0,
      onOpen: openRow,
    };
    return sortable
      ? <SortableLimitCard key={row.id} id={row.id} data={row.data} {...props} />
      : <LimitCard key={row.id} id={row.id} data={row.data} {...props} />;
  });

  const hasRows = rows.length > 0;
  const hasUnconnected = unconnectedCount > 0;
  const canArrange = rows.length > 1 && typeof onMove === "function";
  const canToggleUnconnected = layout.hideUnconnected && hasUnconnected && hasRows;
  const toggleUnconnected = () => { setShowUnconnected((prev) => !prev); };
  const failed = Boolean(loadError);
  // The details show the opened card's own labels, so they line up the same way.
  const openedLabelWidth = (perCard ? labelWidths.byId[openedId] : labelWidths.board) || 0;

  // Each block of the page is a function of its own: the validator that counts
  // raw text in a JSX file reads the code between a closing bracket and the
  // next tag as words.
  function renderGrid() {
    return (
      <div ref={containerRef} data-limit-label-group="" data-testid="limits-board" className={gridClass} {...gridData} style={gridStyle}>
        {arrangingNow ? (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={rows.map((row) => row.id)} strategy={rectSortingStrategy}>
              {cards(true)}
            </SortableContext>
          </DndContext>
        ) : cards(false)}
      </div>
    );
  }

  function renderEmpty() {
    return (
      <div className="tt-empty-state rounded-xl border border-dashed border-oai-gray-300 px-6 py-10 text-center dark:border-oai-gray-700">
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-oai-brand-500/10 text-oai-brand-700 dark:text-oai-brand-300" aria-hidden>
          <Gauge size={22} />
        </div>
        <p className="text-base font-semibold text-oai-black dark:text-oai-white">{copy("limits.board.empty_title")}</p>
        <p className="mt-1 text-sm text-oai-gray-500 dark:text-oai-gray-400">{copy("limits.board.empty_body")}</p>
        {layout.hideUnconnected && !showUnconnected ? (
          <Control
            type="button"
            onClick={() => setShowUnconnected(true)}
            className="mt-4 inline-flex h-9 items-center rounded-lg border border-oai-gray-200 px-3 text-xs font-medium text-oai-gray-600 transition-colors hover:bg-oai-gray-100 hover:text-oai-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500 dark:border-oai-gray-700 dark:text-oai-gray-300 dark:hover:bg-oai-gray-800 dark:hover:text-white"
          >
            {copy("limits.board.how_to_connect")}
          </Control>
        ) : null}
      </div>
    );
  }

  function renderFailed() {
    return (
      <div
        role="alert"
        className="rounded-xl border border-dashed border-oai-gray-300 px-6 py-10 text-center dark:border-oai-gray-700"
      >
        <p className="text-sm font-medium text-oai-black dark:text-oai-white">{copy("limits.board.failed_title")}</p>
        <p className="mt-1 break-words text-sm text-oai-gray-500 dark:text-oai-gray-400">{loadError}</p>
        {typeof onRetry === "function" ? (
          <Control
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex h-9 items-center rounded-lg border border-oai-gray-200 px-3 text-xs font-medium text-oai-gray-600 transition-colors hover:bg-oai-gray-100 hover:text-oai-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500 dark:border-oai-gray-700 dark:text-oai-gray-300 dark:hover:bg-oai-gray-800 dark:hover:text-white"
          >
            {copy("limits.board.retry")}
          </Control>
        ) : null}
      </div>
    );
  }

  function renderToolbar() {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-oai-gray-500 dark:text-oai-gray-400">
          {copy("limits.board.connected_count", { count: connectedCount })}
        </p>
        <div className="flex items-center gap-1.5">
          {canArrange ? (
            <Control
              type="button"
              onClick={() => setArranging((prev) => !prev)}
              aria-pressed={arrangingNow}
              aria-label={copy(arrangingNow ? "limits.board.arrange_done" : "limits.board.arrange")}
              title={copy(arrangingNow ? "limits.board.arrange_done" : "limits.board.arrange")}
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500",
                arrangingNow
                  ? "border-oai-brand-300 bg-oai-brand-50 text-oai-brand-700 dark:border-oai-brand-500/40 dark:bg-oai-brand-500/10 dark:text-oai-brand-300"
                  : "border-oai-gray-200 text-oai-gray-600 hover:bg-oai-gray-100 hover:text-oai-black dark:border-oai-gray-800 dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-white",
              )}
            >
              {arrangingNow ? <Check className="h-4 w-4" aria-hidden /> : <MoveVertical className="h-4 w-4" aria-hidden />}
              <span className="hidden sm:inline">
                {copy(arrangingNow ? "limits.board.arrange_done" : "limits.board.arrange")}
              </span>
            </Control>
          ) : null}
          <Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
            <Popover.Trigger
              render={<Control />}
              aria-label={copy("limits.board.layout")}
              title={copy("limits.board.layout")}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-oai-gray-200 text-oai-gray-600 transition-colors hover:bg-oai-gray-100 hover:text-oai-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500 dark:border-oai-gray-800 dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-white"
            >
              <LayoutGrid className="h-4 w-4" aria-hidden />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner side="bottom" align="end" sideOffset={8} className="z-50">
                <Popover.Popup className="w-72 rounded-xl border border-oai-gray-200 bg-white p-4 shadow-lg dark:border-oai-gray-700 dark:bg-oai-gray-900">
                  <div className="flex flex-col gap-4">
                    <Field label={copy("limits.board.layout_field")}>
                      <SegmentedControl
                        ariaLabel={copy("limits.board.layout_field")}
                        value={layout.layout}
                        onChange={layout.setLayout}
                        options={[
                          { value: LIMITS_LAYOUTS.GRID, label: copy("limits.board.layout.grid") },
                          { value: LIMITS_LAYOUTS.LIST, label: copy("limits.board.layout.list") },
                        ]}
                      />
                    </Field>
                    <Field label={copy("limits.board.density")}>
                      <SegmentedControl
                        ariaLabel={copy("limits.board.density")}
                        value={layout.density}
                        onChange={layout.setDensity}
                        options={[
                          { value: LIMITS_DENSITIES.STANDARD, label: copy("limits.board.density.standard") },
                          { value: LIMITS_DENSITIES.COMPACT, label: copy("limits.board.density.compact") },
                        ]}
                      />
                    </Field>
                    <Field label={copy("limits.board.sort")}>
                      <SegmentedControl
                        ariaLabel={copy("limits.board.sort")}
                        value={layout.sort}
                        onChange={layout.setSort}
                        options={[
                          { value: LIMITS_BOARD_SORTS[0], label: copy("limits.board.sort.order") },
                          { value: LIMITS_BOARD_SORTS[1], label: copy("limits.board.sort.urgent") },
                          { value: LIMITS_BOARD_SORTS[2], label: copy("limits.board.sort.name") },
                        ]}
                      />
                    </Field>
                  </div>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {failed ? renderFailed() : null}
      {!failed ? renderToolbar() : null}

      {!failed && arrangingNow ? (
        <p className="text-xs text-oai-gray-500 dark:text-oai-gray-400">{copy("limits.board.arrange_hint")}</p>
      ) : null}

      {!failed && hasRows ? renderGrid() : null}
      {!failed && !hasRows && hasUnconnected ? renderEmpty() : null}
      {!failed && !hasRows && !hasUnconnected ? (
        <p className="text-sm text-oai-gray-500 dark:text-oai-gray-400">{copy("limits.status.all_hidden")}</p>
      ) : null}

      {!failed && canToggleUnconnected ? (
        <div className="flex justify-center">
          <Control
            type="button"
            onClick={toggleUnconnected}
            aria-expanded={showUnconnected}
            className="inline-flex h-8 items-center rounded-full border border-oai-gray-200 px-3 text-xs text-oai-gray-500 transition-colors hover:bg-oai-gray-100 hover:text-oai-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500 dark:border-oai-gray-800 dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-white"
          >
            {showUnconnected
              ? copy("limits.board.hide_unconnected")
              : copy("limits.board.show_unconnected", { count: unconnectedCount })}
          </Control>
        </div>
      ) : null}

      <ProviderLimitDialog
        row={openedRow}
        mode={effectiveMode}
        labelWidth={openedLabelWidth}
        onKeySaved={onProviderKeySaved}
        onClose={() => setOpenedId(null)}
      />
    </div>
  );
}
