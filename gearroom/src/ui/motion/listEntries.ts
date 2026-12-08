export interface EntryItem { id: string; actorId?: string | null }
export interface EntryDiff {
  /** Ids to remember for the next comparison. */
  seen: Set<string>;
  /** Genuinely new entries to animate in (empty when nothing should move). */
  added: string[];
  /** Of `added`: entries by another person (live, via realtime) — they get the accent flash. */
  live: string[];
}

/** More new entries than this at once (reconnect, catching up) are taken in silently. */
export const BURST_MAX = 5;

/**
 * Which list entries are new since the last render. Nothing moves on the first render (`prev` null), on the first data
 * after an empty start, on a reload with the same ids, on a burst over BURST_MAX or on a wholly different set (an
 * organisation or mode switch): those only update what is remembered.
 */
export function diffEntries(prev: ReadonlySet<string> | null, items: readonly EntryItem[], currentUserId?: string): EntryDiff {
  const seen = new Set(items.map((i) => i.id));
  const none = { seen, added: [], live: [] };
  if (!prev || prev.size === 0) return none;
  const fresh = items.filter((i) => !prev.has(i.id));
  if (fresh.length === 0 || fresh.length > BURST_MAX || fresh.length === items.length) return none;
  return {
    seen,
    added: fresh.map((i) => i.id),
    live: fresh.filter((i) => i.actorId != null && i.actorId !== currentUserId).map((i) => i.id),
  };
}
