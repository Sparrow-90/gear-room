import type { ActivityEvent } from '../domain/types';
import { noteEventLabel } from './eventLabels';
import { formatAgo } from './formatTime';

/** Polish month names in the genitive („5 grudnia”). Hardcoded: no dependence on the runtime's ICU data. */
const MONTHS = [
  'stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
  'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia',
] as const;

const NO_DATE = 'Bez daty';
/** Fewest consecutive same events that fold into one row. */
const MIN_RUN = 3;

const parse = (iso: string): Date | null => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
};
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** Local calendar day as a key (never sliced from the ISO text, which is UTC). */
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
/** The viewer's local calendar day of `now` as a key: changes when the day turns (memo dependency). */
export const localDayKey = (now: Date) => dayKey(now);
const pad = (n: number) => String(n).padStart(2, '0');

/** „5 grudnia”, with the year when it is not the current one: „5 grudnia 2025”. */
export function monthDay(d: Date, now: Date = new Date()): string {
  const base = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === now.getFullYear() ? base : `${base} ${d.getFullYear()}`;
}

/** Header of a day in the activity log (viewer's local time): „Dziś”, „Wczoraj”, „5 grudnia”; a future date is today. */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const d = parse(iso);
  if (!d) return NO_DATE;
  const days = Math.round((dayStart(now) - dayStart(d)) / 86_400_000);
  if (days <= 0) return 'Dziś';
  if (days === 1) return 'Wczoraj';
  return monthDay(d, now);
}

/** Time of an entry: relative within today („12 min temu”), the clock time on older days („22:40”). */
export function eventTime(iso: string, now: Date = new Date()): string {
  const d = parse(iso);
  if (!d) return '—';
  if (dayStart(d) >= dayStart(now)) return formatAgo(d, now);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const text = (v: unknown): v is string => typeof v === 'string' && v !== '';

/** Whether the event shows a note (see EventNote): a checkout note, or the old / new text of a note change. */
export function hasNote(e: ActivityEvent): boolean {
  if (e.action === 'CHECKOUT') return text(e.payload?.note);
  if (e.action === 'LOAN_NOTE_UPDATED') return text(e.payload?.before) || text(e.payload?.after);
  return false;
}

/**
 * One row of the log: a single event, or a run of the same event by the same person folded together (newest first).
 * `key` is the oldest event's id, so the row keeps its identity (and its expanded state) when a newer event joins;
 * `newest` is where the row sits in time.
 */
export interface FeedItem {
  kind: 'single' | 'run';
  key: string;
  newest: ActivityEvent;
  events: ActivityEvent[];
}

export interface FeedDay { key: string; label: string; items: FeedItem[] }

const sameKind = (a: ActivityEvent, b: ActivityEvent) =>
  a.actorId === b.actorId && a.action === b.action && noteEventLabel(a) === noteEventLabel(b);

const item = (events: ActivityEvent[], kind: FeedItem['kind']): FeedItem =>
  ({ kind, key: events[events.length - 1].id, newest: events[0], events });

/** Can be part of a run: about a piece of gear, without a note. */
const foldable = (e: ActivityEvent) => !!e.assetId && !hasNote(e);

/**
 * Folds runs of ≥3 consecutive same events (same person, same kind) within one day, for events newest first. The row
 * says „N szt.”, so a run holds only events about gear, each about a different piece: an event without gear (a layout
 * save), with a note, or about gear already in the run ends it. Runs are cut from the oldest event on, so a new event
 * can only extend the newest run or start a row of its own: older boundaries (and the rows' keys) never move.
 */
function collapse(newestFirst: ActivityEvent[]): FeedItem[] {
  const events = [...newestFirst].reverse();
  const out: FeedItem[] = [];
  let i = 0;
  while (i < events.length) {
    let j = i + 1;
    if (foldable(events[i])) {
      const seen = new Set([events[i].assetId]);
      while (j < events.length && foldable(events[j]) && sameKind(events[i], events[j]) && !seen.has(events[j].assetId)) {
        seen.add(events[j].assetId);
        j += 1;
      }
    }
    const chunk = events.slice(i, j); // oldest first, like `out` until the final reverse
    if (chunk.length >= MIN_RUN) out.push(item([...chunk].reverse(), 'run'));
    else chunk.forEach((e) => out.push(item([e], 'single')));
    i = j;
  }
  return out.reverse();
}

/**
 * The activity log by local calendar day, for events already sorted newest first (`byTimeDesc`); unreadable
 * timestamps (sorted last) form a final „Bez daty” group. Within a day, runs of the same event fold together.
 */
export function activityDays(events: readonly ActivityEvent[], now: Date = new Date()): FeedDay[] {
  const days: { key: string; label: string; events: ActivityEvent[] }[] = [];
  for (const e of events) {
    const d = parse(e.occurredAt);
    // A future timestamp (clock skew) belongs to today, like its „Dziś” label.
    const key = d ? dayKey(d.getTime() > now.getTime() ? now : d) : 'none';
    const last = days[days.length - 1];
    if (last && last.key === key) last.events.push(e);
    else days.push({ key, label: dayLabel(e.occurredAt, now), events: [e] });
  }
  return days.map((d) => ({ key: d.key, label: d.label, items: collapse(d.events) }));
}
