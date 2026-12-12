import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, Download, Lock } from "lucide-react";
import { copy } from "../../lib/copy";
import { siteOrigin } from "../../lib/config";
import { cn } from "../../lib/cn";
import { safeWriteClipboardImage } from "../../lib/safe-browser";
import { useInsforgeAuth } from "../../contexts/InsforgeAuthContext.jsx";
import {
  saveShareImageToDownloads,
  copyShareImageToClipboard,
  type SaveImageResult,
} from "./native-save";
import {
  captureShareCard,
  downloadBlobAsFile,
  blobToPngDataUrl,
} from "./capture-share-card";
import { fitScale } from "./share-preview-scale";
import { NEON_PALETTE } from "./variants/AnnualReportCard.jsx";
import { BROADSHEET_PALETTE } from "./variants/BroadsheetCard.jsx";
import {
  ShareCard,
  SHARE_VARIANTS,
  getShareVariantLabel,
  getVariantSize,
} from "./ShareCard.jsx";

function isNativeEmbed(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean((window as any)?.webkit?.messageHandlers?.nativeBridge);
}

type ToastKind = "info" | "success" | "error";
type Toast = { id: number; kind: ToastKind; text: string };

function useToast() {
  const [toast, setToast] = useState<Toast | null>(null);
  const timerRef = useRef<number | null>(null);
  const push = useCallback((text: string, kind: ToastKind = "info") => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setToast({ id: Date.now(), kind, text });
    timerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);
  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    [],
  );
  return { toast, push };
}

/**
 * The room the preview has, and the scale the card is drawn at to fit it
 * whole. The room is the element's own size less its padding, measured when
 * the dialog is shown (`shown`: the dialog is mounted closed too, when
 * there is no preview to measure) and whenever it changes; until it is laid
 * out, the card is drawn as wide as it may be and no smaller.
 */
function useFitScale(cardWidth: number, cardHeight: number, shown: boolean) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (!shown) return undefined;
    const box = ref.current;
    if (!box) return undefined;
    const measure = () => {
      const style = window.getComputedStyle(box);
      const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
      const next = {
        width: Math.max(0, box.clientWidth - padX),
        height: Math.max(0, box.clientHeight - padY),
      };
      setRoom((prev) => (prev.width === next.width && prev.height === next.height ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [shown]);
  return { ref, scale: fitScale({ ...room, cardWidth, cardHeight }) };
}

/** The look of the neon card in a few squares: night blue, a month's cells in violet. */
function NeonSwatch() {
  const cells = [0, 1, 2, 0, 3, 1, 0, 2, 4, 1, 0, 0, 3, 1, 2, 0, 1, 0, 0, 2, 1, 3, 0, 0];
  const glass = { background: NEON_PALETTE.glass, boxShadow: `inset 0 0 0 1px ${NEON_PALETTE.cells[0]}` };
  return (
    <span aria-hidden className="flex h-[68px] flex-col justify-center gap-1.5 rounded-lg px-3" style={{ background: NEON_PALETTE.bg }}>
      <span className="flex justify-between">
        <span className="h-1.5 w-10 rounded-full" style={{ background: NEON_PALETTE.dim }} />
        <span className="h-1.5 w-4 rounded-full" style={{ background: NEON_PALETTE.accent }} />
      </span>
      <span className="grid grid-cols-12 gap-[3px]">
        {cells.map((cell, index) => (
          <span key={index} className="aspect-square rounded-[2px]" style={{ background: NEON_PALETTE.cells[cell] }} />
        ))}
      </span>
      <span className="flex gap-1.5">
        <span className="h-2 flex-1 rounded" style={glass} />
        <span className="h-2 flex-1 rounded" style={glass} />
      </span>
    </span>
  );
}

/** The look of the broadsheet card: ivory paper, black rules, one line of vermillion. */
function BroadsheetSwatch() {
  return (
    <span aria-hidden className="flex h-[68px] flex-col justify-center gap-1 rounded-lg px-3" style={{ background: BROADSHEET_PALETTE.paper }}>
      <span className="flex items-center justify-between" style={{ borderBottom: `1px solid ${BROADSHEET_PALETTE.ink}`, paddingBottom: 3 }}>
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: BROADSHEET_PALETTE.vermillion }} />
        <span className="h-1 w-12" style={{ background: BROADSHEET_PALETTE.ink }} />
      </span>
      <span className="text-[30px] font-black leading-none tracking-tight" style={{ color: BROADSHEET_PALETTE.ink, fontFamily: '"Instrument Serif", "Times New Roman", Georgia, serif' }}>
        {"42"}
      </span>
      <span style={{ height: 2, background: BROADSHEET_PALETTE.vermillion }} />
    </span>
  );
}

const SWATCHES: Record<string, () => JSX.Element> = { "annual-report": NeonSwatch, broadsheet: BroadsheetSwatch };

/** One of the two looks the card comes in, as a tile to choose it by. */
function StyleTile({ id, selected, onSelect }: { id: string; selected: boolean; onSelect: (id: string) => void }) {
  const Swatch = SWATCHES[id] || NeonSwatch;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(id)}
      className={cn(
        "min-w-0 flex-1 rounded-xl border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500/50",
        selected
          ? "border-oai-black bg-white ring-1 ring-oai-black dark:border-white dark:bg-oai-gray-900 dark:ring-white"
          : "border-oai-gray-200 bg-white hover:border-oai-gray-400 dark:border-oai-gray-800 dark:bg-oai-gray-900 dark:hover:border-oai-gray-600",
      )}
    >
      <Swatch />
      <span className={cn("mt-2 flex items-center justify-between gap-2 text-xs font-medium", selected ? "text-oai-black dark:text-white" : "text-oai-gray-500 dark:text-oai-gray-400")}>
        {getShareVariantLabel(id)}
        {selected ? <Check size={14} strokeWidth={2.5} aria-hidden /> : null}
      </span>
    </button>
  );
}

/**
 * A thing to do with the card: its mark over its name over a word of what it
 * does. The first of them — copying the image, which goes anywhere an image
 * goes — is drawn filled.
 */
function ActionTile({ onClick, disabled, icon, label, hint, emphasis = false }: any) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex min-h-[88px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl border px-3 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500/50 disabled:cursor-not-allowed disabled:opacity-60",
        emphasis
          ? "border-oai-black bg-oai-black text-white hover:bg-oai-gray-800 dark:border-white dark:bg-white dark:text-oai-black dark:hover:bg-oai-gray-200"
          : "border-oai-gray-200 bg-white text-oai-black hover:border-oai-gray-400 dark:border-oai-gray-800 dark:bg-oai-gray-900 dark:text-white dark:hover:border-oai-gray-600",
      )}
    >
      {icon}
      <span className="text-sm font-semibold">{label}</span>
      <span className={cn("text-[11px]", emphasis ? "opacity-70" : "text-oai-gray-500 dark:text-oai-gray-400")}>{hint}</span>
    </button>
  );
}

const FIELD_LABEL = "mb-1.5 block text-[11px] uppercase tracking-[0.18em] text-oai-gray-500 dark:text-oai-gray-400";

export function ShareModal({ open, onClose, data, twitterText }: any) {
  const [busy, setBusy] = useState<null | "x" | "copy" | "download">(null);
  const [handleOverride, setHandleOverride] = useState<string>("");
  const [variant, setVariant] = useState<string>("annual-report");
  const cardRef = useRef<HTMLDivElement | null>(null);
  const { toast, push } = useToast();

  // Grab avatar URL from auth context for share card
  const insforge = useInsforgeAuth();
  const avatarUrl = useMemo(() => {
    const user = insforge?.user;
    if (!user || typeof user !== "object") return null;
    const meta = (user as any).user_metadata || {};
    const prof = (user as any).profile || {};
    // The picture picked in the settings page wins over the provider's.
    const u = prof.avatar_url || meta.avatar_url || meta.picture || (user as any).avatar_url;
    return typeof u === "string" && u.trim() ? u.trim() : null;
  }, [insforge?.user]);

  // Reset state on open
  useEffect(() => {
    if (!open) return;
    setBusy(null);
    setHandleOverride(data?.handle || "");
  }, [open, data?.handle]);

  // Merge handle override + avatar into data for the card
  const cardData = data ? { ...data, handle: handleOverride || data.handle, avatarUrl } : data;

  // Variant-aware dimensions
  const { width: cardW, height: cardH } = getVariantSize(variant);
  // The preview is drawn as small as the room it has asks for, never larger.
  const { ref: previewRef, scale } = useFitScale(cardW, cardH, open);

  // ESC to close
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  const ensureCardBlob = useCallback(async (): Promise<Blob | null> => {
    const node = cardRef.current;
    if (!node) return null;
    try {
      return await captureShareCard(node);
    } catch (error) {
      console.warn("[share] capture failed", error);
      return null;
    }
  }, []);

  const handleCopy = useCallback(async () => {
    if (busy) return;
    setBusy("copy");
    const blob = await ensureCardBlob();
    if (!blob) {
      push(copy("share.toast.failed"), "error");
      setBusy(null);
      return;
    }
    let ok = false;
    if (isNativeEmbed()) {
      const dataUrl = await blobToPngDataUrl(blob);
      if (dataUrl) {
        const result = await copyShareImageToClipboard(dataUrl);
        ok = result.ok;
      }
    } else {
      ok = await safeWriteClipboardImage(blob);
    }
    push(ok ? copy("share.toast.copied") : copy("share.toast.failed"), ok ? "success" : "error");
    setBusy(null);
  }, [busy, ensureCardBlob, push]);

  const buildFilename = useCallback(
    () => `tokentracker-share-${Date.now()}.png`,
    [],
  );

  const handleDownload = useCallback(async () => {
    if (busy) return;
    setBusy("download");
    const blob = await ensureCardBlob();
    if (!blob) {
      push(copy("share.toast.failed"), "error");
      setBusy(null);
      return;
    }
    if (isNativeEmbed()) {
      const dataUrl = await blobToPngDataUrl(blob);
      if (dataUrl) {
        const result: SaveImageResult = await saveShareImageToDownloads(
          dataUrl,
          buildFilename(),
        );
        if (result.ok) {
          push(copy("share.toast.downloaded"), "success");
          setBusy(null);
          return;
        }
      }
    }
    const ok = downloadBlobAsFile(blob, buildFilename());
    push(ok ? copy("share.toast.downloaded") : copy("share.toast.failed"), ok ? "success" : "error");
    setBusy(null);
  }, [busy, ensureCardBlob, buildFilename, push]);

  const handleShareX = useCallback(async () => {
    if (busy) return;
    setBusy("x");
    const blob = await ensureCardBlob();
    if (!blob) {
      push(copy("share.toast.failed"), "error");
      setBusy(null);
      return;
    }
    // In native WKWebView: save image via bridge, then open URL via bridge.
    // downloadBlobAsFile creates a blob: URL <a> click which navigates the
    // entire WKWebView away from the dashboard. Avoid it in native context.
    if (isNativeEmbed()) {
      const dataUrl = await blobToPngDataUrl(blob);
      if (dataUrl) {
        await saveShareImageToDownloads(dataUrl, buildFilename());
        push(copy("share.toast.downloaded"), "success");
      }
    } else {
      const copied = await safeWriteClipboardImage(blob);
      if (!copied) {
        downloadBlobAsFile(blob, buildFilename());
      } else {
        push(copy("share.toast.copied"), "success");
      }
    }
    const intentUrl = new URL("https://twitter.com/intent/tweet");
    if (twitterText) intentUrl.searchParams.set("text", twitterText);
    // Attach a clickable link so the tweet drives traffic back (and is
    // attributable via ?ref=share). Point at the sharer's own profile when
    // signed in so it lands on their stats + badge, not the generic homepage.
    // Without `url` the X intent only carries the pasted image.
    const shareUserId = (insforge?.user as any)?.id;
    const sharePath = typeof shareUserId === "string" && shareUserId ? `/u/${shareUserId}` : "/";
    intentUrl.searchParams.set("url", `${siteOrigin()}${sharePath}?ref=share`);
    // Use location.href in native embed so WKUIDelegate.createWebView
    // (which intercepts window.open and opens in system browser) fires.
    // window.open with _blank sometimes navigates the WKWebView itself.
    if (isNativeEmbed()) {
      try {
        (window as any).webkit?.messageHandlers?.nativeBridge?.postMessage({
          type: "action", name: "openURL", value: intentUrl.toString(),
        });
      } catch {
        window.open(intentUrl.toString(), "_blank", "noopener,noreferrer");
      }
    } else {
      window.open(intentUrl.toString(), "_blank", "noopener,noreferrer");
    }
    setBusy(null);
  }, [busy, ensureCardBlob, push, twitterText, buildFilename, insforge]);


  if (!open) return null;

  const locked = Boolean(busy);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={copy("share.modal.title")}
      data-screenshot-exclude="true"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6"
      style={{ background: "rgba(10,10,10,0.72)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      {/* Hidden render target for html-to-image — variant-sized.
          Uses clip + opacity to hide visually while keeping the element
          in-layout so WKWebView actually paints it (off-screen positioning
          with left:-20000 causes WKWebView to skip rendering). */}
      <div
        aria-hidden
        style={{
          position: "fixed",
          left: 0,
          top: 0,
          width: cardW,
          height: cardH,
          pointerEvents: "none",
          opacity: 0,
          zIndex: -1,
          clip: "rect(0,0,0,0)",
          overflow: "hidden",
        }}
      >
        <ShareCard ref={cardRef} data={cardData} variant={variant} />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 12 }}
        transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative flex max-h-[92vh] w-full max-w-[1040px] flex-col overflow-hidden rounded-2xl border border-oai-gray-200 bg-white shadow-oai-lg dark:border-oai-gray-800 dark:bg-oai-black"
      >
        {/* Wide enough, the preview and what there is to do with the card
            share one row of a fixed height, so that the preview's room is
            known and the card is drawn to fit it whole. Narrower, the
            preview keeps a share of the window's height and the rest
            follows under it. */}
        <div className="oai-scrollbar flex max-h-[92vh] flex-col overflow-y-auto lg:h-[min(92vh,820px)] lg:flex-row lg:overflow-hidden">
          {/* Preview */}
          <div
            ref={previewRef}
            role="img"
            aria-label={copy("share.modal.preview_aria")}
            className="relative flex h-[42vh] min-h-[250px] shrink-0 items-center justify-center overflow-hidden bg-oai-gray-50 px-4 pb-7 pt-4 dark:bg-oai-gray-950 sm:px-5 lg:h-auto lg:min-h-0 lg:flex-1 lg:px-7 lg:pb-8 lg:pt-7"
          >
            <div
              data-share-preview="true"
              className={cn("relative overflow-hidden rounded-xl shadow-oai-md ring-1 ring-black/5 transition-opacity dark:ring-white/10", busy && "opacity-80")}
              style={{ width: cardW * scale, height: cardH * scale }}
            >
              <div
                style={{
                  width: cardW,
                  height: cardH,
                  transform: `scale(${scale})`,
                  transformOrigin: "top left",
                }}
              >
                <ShareCard data={cardData} variant={variant} />
              </div>
              {/* Generating overlay */}
              {busy ? (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-white/75 dark:bg-black/55">
                  <svg className="animate-spin h-6 w-6 text-oai-gray-500" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  <span className="text-xs font-medium text-oai-gray-700 dark:text-oai-gray-200">{copy("share.toast.working")}</span>
                </div>
              ) : null}
            </div>
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-2.5 text-center text-[11px] tabular-nums tracking-wide text-oai-gray-400 dark:text-oai-gray-500"
            >
              {copy("share.modal.size", { width: cardW, height: cardH })}
            </div>
          </div>

          {/* What there is to do with the card */}
          <div className="flex w-full shrink-0 flex-col gap-5 border-t border-oai-gray-200 p-5 dark:border-oai-gray-800 sm:p-6 lg:w-[344px] lg:overflow-y-auto lg:border-l lg:border-t-0">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-oai-black dark:text-oai-white">
                  {copy("share.modal.title")}
                </h2>
                <p className="mt-1 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
                  {copy("share.modal.subtitle")}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={copy("share.modal.close")}
                className="rounded-md p-1.5 text-oai-gray-500 transition-colors hover:bg-oai-gray-100 hover:text-oai-black dark:hover:bg-oai-gray-800 dark:hover:text-oai-white"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Display name */}
            <div>
              <label htmlFor="share-handle" className={FIELD_LABEL}>
                {copy("share.modal.name_label")}
              </label>
              <input
                id="share-handle"
                type="text"
                value={handleOverride}
                onChange={(e) => setHandleOverride(e.target.value)}
                placeholder={copy("share.modal.name_placeholder")}
                className="w-full rounded-lg border border-oai-gray-200 bg-white px-3 py-2 text-sm text-oai-black transition-colors placeholder:text-oai-gray-400 focus:outline-none focus:ring-1 focus:ring-inset focus:ring-oai-brand dark:border-oai-gray-800 dark:bg-oai-gray-900 dark:text-oai-white dark:placeholder:text-oai-gray-600"
              />
            </div>

            {/* Style */}
            <div>
              <span className={FIELD_LABEL}>{copy("share.modal.style_label")}</span>
              <div className="flex gap-2.5">
                {(SHARE_VARIANTS as { id: string; labelKey?: string }[]).map((v) => (
                  <StyleTile
                    key={v.id}
                    id={v.id}
                    selected={variant === v.id}
                    onSelect={(id) => setVariant(id)}
                  />
                ))}
              </div>
            </div>

            {/* Save or share */}
            <div>
              <span className={FIELD_LABEL}>{copy("share.modal.section.save")}</span>
              <div className="grid grid-cols-2 gap-2">
                <ActionTile onClick={handleCopy} disabled={locked} emphasis label={copy("share.modal.action.copy")} hint={copy("share.modal.hint.copy")}
                  icon={<Copy size={20} strokeWidth={2} aria-hidden />} />
                <ActionTile onClick={handleDownload} disabled={locked} label={copy("share.modal.action.download")} hint="PNG"
                  icon={<Download size={20} strokeWidth={2} aria-hidden />} />
              </div>
              <button
                type="button"
                onClick={handleShareX}
                disabled={locked}
                className={cn(
                  "mt-2 flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500/50 disabled:cursor-not-allowed disabled:opacity-60",
                  "border-oai-gray-200 bg-white text-oai-black hover:border-oai-gray-400 dark:border-oai-gray-800 dark:bg-oai-gray-900 dark:text-white dark:hover:border-oai-gray-600",
                )}
              >
                <span className="flex items-center gap-3">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                  <span className="text-sm font-semibold">{copy("share.modal.action.x")}</span>
                </span>
                <span className="text-[11px] text-oai-gray-500 dark:text-oai-gray-400">
                  {busy === "x" ? copy("share.toast.working") : copy("share.modal.hint.x")}
                </span>
              </button>
            </div>

            <p className="mt-auto flex items-start gap-2 border-t border-oai-gray-200 pt-4 text-[11px] leading-relaxed text-oai-gray-500 dark:border-oai-gray-800 dark:text-oai-gray-400">
              <Lock size={13} strokeWidth={2} aria-hidden className="mt-0.5 shrink-0" />
              <span>{copy("share.modal.footer")}</span>
            </p>
          </div>
        </div>

        {/* Toast */}
        <AnimatePresence>
          {toast ? (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="pointer-events-none absolute left-1/2 bottom-4 -translate-x-1/2"
            >
              <div
                className={[
                  "px-4 py-2 rounded-full text-xs font-medium shadow-oai-md",
                  toast.kind === "error"
                    ? "bg-red-600 text-white"
                    : toast.kind === "success"
                      ? "bg-oai-black dark:bg-oai-white text-oai-white dark:text-oai-black"
                      : "bg-oai-gray-800 text-white",
                ].join(" ")}
              >
                {toast.text}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
