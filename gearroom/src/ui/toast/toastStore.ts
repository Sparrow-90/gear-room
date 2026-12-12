import { create } from 'zustand';
import { DURATION } from '../motion/tokens';

/** How long a toast stays (ms of running time; pauses do not count). */
export const TOAST_MS = 4000;
/** Exit length: the toast stays in the DOM this long after it starts leaving (`--d-toast-exit`). */
export const TOAST_EXIT_MS = DURATION['toast-exit'];
/** At most this many toasts on screen; a new one pushes the oldest out. */
export const MAX_TOASTS = 3;

/**
 * What a toast says: `text`, then `strong` in bold (an item name: user input, so never HTML), then `after`.
 * `tone: 'attention'` (a fault report) gets the accent edge; everything else the neutral one.
 */
export interface ToastInput { text: string; strong?: string; after?: string; tone?: 'attention' }
export interface Toast extends ToastInput { id: number; leaving: boolean }

interface ToastState {
  toasts: Toast[];
  /** The latest shown text for the live region; `n` grows with every show, so a repeat is announced again. */
  announce: { text: string; n: number } | null;
}

export const useToastStore = create<ToastState>()(() => ({ toasts: [], announce: null }));

/** The toast as one plain sentence. */
export const toastText = (t: ToastInput) => `${t.text}${t.strong ?? ''}${t.after ?? ''}`;
const keyOf = (t: ToastInput) => `${t.tone ?? ''}|${toastText(t)}`;

/** Why the countdown is paused: hover / focus on the stack, or the tab is hidden. */
export type HoldReason = 'hover' | 'focus' | 'hidden';

let nextId = 1;
let announced = 0;
const holds = new Set<HoldReason>();
/** Countdown of each toast on screen: running time left, when it last (re)started, its timeout. */
const clocks = new Map<number, { remaining: number; startedAt: number; timer: ReturnType<typeof setTimeout> | null }>();
const exits = new Map<number, ReturnType<typeof setTimeout>>();

const running = () => holds.size === 0;

function startClock(id: number) {
  const c = clocks.get(id);
  if (!c || c.timer) return;
  c.startedAt = Date.now();
  c.timer = setTimeout(() => dismissToast(id), c.remaining);
}
function stopClock(id: number) {
  const c = clocks.get(id);
  if (!c?.timer) return;
  clearTimeout(c.timer);
  c.timer = null;
  c.remaining = Math.max(0, c.remaining - (Date.now() - c.startedAt));
}
function dropClock(id: number) {
  const c = clocks.get(id);
  if (c?.timer) clearTimeout(c.timer);
  clocks.delete(id);
}
function cancelExit(id: number) {
  const t = exits.get(id);
  if (t) clearTimeout(t);
  exits.delete(id);
}

/** Shows a toast. The same one already on screen (or leaving) is replaced: moved to the bottom, its 4 s restarted. */
export function showToast(input: ToastInput): void {
  const { toasts } = useToastStore.getState();
  const key = keyOf(input);
  const same = toasts.find((t) => keyOf(t) === key);
  const id = same?.id ?? nextId++;
  if (same) {
    cancelExit(id);
    dropClock(id);
  }
  const toast: Toast = { ...input, id, leaving: false };
  const next = [...toasts.filter((t) => t.id !== id), toast];
  // Over the limit: the oldest toasts still on screen leave.
  const extra = next.filter((t) => !t.leaving).length - MAX_TOASTS;
  const pushedOut = next.filter((t) => !t.leaving).slice(0, Math.max(0, extra)).map((t) => t.id);
  announced++;
  useToastStore.setState({ toasts: next, announce: { text: toastText(input), n: announced } });
  clocks.set(id, { remaining: TOAST_MS, startedAt: Date.now(), timer: null });
  if (running()) startClock(id);
  pushedOut.forEach(dismissToast);
}

/** Starts the toast's exit; it is removed once the exit has played. */
export function dismissToast(id: number): void {
  const t = useToastStore.getState().toasts.find((x) => x.id === id);
  if (!t || t.leaving) return;
  dropClock(id);
  useToastStore.setState((s) => ({ toasts: s.toasts.map((x) => (x.id === id ? { ...x, leaving: true } : x)) }));
  exits.set(id, setTimeout(() => {
    exits.delete(id);
    useToastStore.setState((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }));
  }, TOAST_EXIT_MS));
}

/** Pauses every countdown for `reason` (reasons add up: all must be released). */
export function holdToasts(reason: HoldReason): void {
  if (holds.has(reason)) return;
  const was = running();
  holds.add(reason);
  if (was) [...clocks.keys()].forEach(stopClock);
}

/** Releases `reason`; with no reason left the countdowns continue with the time they had left. */
export function releaseToasts(reason: HoldReason): void {
  if (!holds.delete(reason)) return;
  if (running()) [...clocks.keys()].forEach(startClock);
}

/** Bumped by every reset: a toast scoped to an older epoch belongs to a session that is gone. */
let epoch = 0;

/**
 * Captured before an action's request: the returned function shows the toast only if the session (and every reset)
 * stayed the same meanwhile, so a late result never shows up in the next account's session.
 */
export function toastScope(): (input: ToastInput) => void {
  const mine = epoch;
  return (input) => {
    if (epoch === mine) showToast(input);
  };
}

/** Clears everything (tests; a fresh session). */
export function resetToasts(): void {
  epoch++;
  clocks.forEach((c) => c.timer && clearTimeout(c.timer));
  clocks.clear();
  exits.forEach(clearTimeout);
  exits.clear();
  holds.clear();
  useToastStore.setState({ toasts: [], announce: null });
}

