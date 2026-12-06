import { Component, type ReactNode, type RefObject } from 'react';
import { diffEntries, type EntryItem } from './listEntries';
import { play } from './play';
import { DURATION } from './tokens';

interface ListMotionProps {
  /** Stable container of the rows; rows carry `data-motion-id` = the item id. */
  rootRef: RefObject<HTMLElement | null>;
  /** What counts as an entry (may be wider than the rendered rows, e.g. all assets incl. hidden archived ones). */
  items: readonly EntryItem[];
  currentUserId?: string;
  children: ReactNode;
}

interface Snapshot {
  seen: Set<string>;
  added: string[];
  live: string[];
  /** Row → its top relative to the root before the update, including any transform still in flight. */
  before: Map<Element, number> | null;
}

const rowsOf = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[data-motion-id]')];

/**
 * Mockup §4: genuinely new entries come in from above (opacity 0, translateY(-10px) scale(.98) on `--d-list`), the rows
 * already there slide to their new place (FLIP, same duration), and an entry by another person gets an accent flash
 * on its `::before` (.45 → 0 on `--d-flash`, 120 ms in). Nothing moves on the first render, on reloads with the same
 * ids or on a burst (see `diffEntries`). A class for `getSnapshotBeforeUpdate`: the rows are measured before the DOM
 * changes, from where they are drawn right now, so a second entry mid-slide continues from there.
 */
export class ListMotion extends Component<ListMotionProps> {
  private seen: Set<string> | null = null;

  componentDidMount() {
    this.seen = diffEntries(null, this.props.items).seen;
  }

  getSnapshotBeforeUpdate(): Snapshot {
    const diff = diffEntries(this.seen, this.props.items, this.props.currentUserId);
    const root = this.props.rootRef.current;
    if (!diff.added.length || !root) return { ...diff, before: null };
    const top = root.getBoundingClientRect().top;
    return { ...diff, before: new Map(rowsOf(root).map((r) => [r, r.getBoundingClientRect().top - top])) };
  }

  componentDidUpdate(_: ListMotionProps, __: unknown, snap: Snapshot) {
    this.seen = snap.seen;
    const root = this.props.rootRef.current;
    if (!snap.before || !root) return;
    const rows = rowsOf(root);
    rows.forEach((r) => r.getAnimations?.().forEach((a) => a.cancel()));
    const rootTop = root.getBoundingClientRect().top;
    const added = new Set(snap.added);
    const live = new Set(snap.live);
    const vh = window.innerHeight || Infinity;
    // Read every layout first, then start the animations: no read/write interleaving (one layout pass).
    const moves: { row: HTMLElement; dy: number }[] = [];
    for (const row of rows) {
      const id = row.getAttribute('data-motion-id') ?? '';
      if (added.has(id)) continue;
      const was = snap.before.get(row);
      if (was == null) continue;
      const rect = row.getBoundingClientRect();
      const dy = was - (rect.top - rootTop);
      // Off-screen rows (a long log) just take their place.
      if (Math.abs(dy) < 0.5 || rect.bottom + Math.abs(dy) < 0 || rect.top - Math.abs(dy) > vh) continue;
      moves.push({ row, dy });
    }
    for (const row of rows) {
      const id = row.getAttribute('data-motion-id') ?? '';
      if (!added.has(id)) continue;
      play(row, [{ opacity: 0, transform: 'translateY(-10px) scale(0.98)' }, { opacity: 1, transform: 'none' }], { duration: DURATION.list });
      if (live.has(id)) play(row, [{ opacity: 0.45 }, { opacity: 0 }], { duration: DURATION.flash, delay: 120, pseudoElement: '::before' });
    }
    for (const { row, dy } of moves) play(row, [{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: DURATION.list });
  }

  render() {
    return this.props.children;
  }
}
