import { useSyncExternalStore } from "react";

// What the dashboard remembers about a server switch it has just made, for
// the reload that follows: the page comes back signed out on the new server
// and, without a word, would look as if nothing had happened. Session
// storage, so the note belongs to the tab that switched and does not outlive
// it; it goes as soon as the user signs in, dismisses it, or a day passes.
// Storage is the only state: every read goes back to it, so two parts of the
// page showing the note at once cannot disagree.
const KEY = "tokentracker_instance_switch_v1";
const KINDS = ["official", "hosted", "custom"];
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

const listeners = new Set();
let lastRaw;
let current;

const clip = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");

function parse(raw) {
  if (typeof raw !== "string") return null;
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || !KINDS.includes(value.kind) || !clip(value.label, 200)) return null;
    return {
      label: clip(value.label, 200),
      kind: value.kind,
      email: clip(value.email, 254) || null,
      created: value.created === true,
      verification: value.verification === true,
      at: Number.isFinite(value.at) ? value.at : Date.now(),
    };
  } catch {
    return null;
  }
}

function readRaw() {
  try {
    return window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function writeRaw(raw) {
  try {
    if (raw === null) window.sessionStorage.removeItem(KEY);
    else window.sessionStorage.setItem(KEY, raw);
  } catch {
    // Storage may be unavailable; the next read then finds nothing, which
    // costs the note and nothing else.
  }
}

function snapshot() {
  const raw = readRaw();
  if (raw !== lastRaw) {
    lastRaw = raw;
    current = parse(raw);
  }
  if (current && Date.now() - current.at > MAX_AGE_MS) {
    writeRaw(null);
    lastRaw = null;
    current = null;
  }
  return current;
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  for (const listener of listeners) listener();
}

/**
 * Keep a note of the switch for the page that comes back after the reload.
 * `notice` is { label, kind, email?, created?, verification? }; `email` is
 * the address of an account the switch created, and only prefills the
 * sign-in dialog.
 */
export function rememberInstanceSwitch(notice) {
  const value = parse(JSON.stringify({ ...notice, at: Date.now() }));
  if (!value) return;
  writeRaw(JSON.stringify(value));
  notify();
}

export function clearInstanceSwitch() {
  writeRaw(null);
  notify();
}

export function readInstanceSwitch() {
  return snapshot();
}

/** The pending note, or null. Re-renders when it is remembered or cleared. */
export function useInstanceSwitchNotice() {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}
