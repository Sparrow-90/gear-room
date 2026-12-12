import type { ActivityEvent } from '../domain/types';
import { hasNote } from './activityFeed';

const text = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

/** Note texts carried by an event: a checkout note, or the old (struck out) and new text of a note change. */
export function EventNote({ event }: { event: ActivityEvent }) {
  if (!hasNote(event)) return null;
  const p = event.payload;
  if (event.action === 'CHECKOUT') {
    const note = text(p?.note);
    return note ? <span className="note-quote">{note}</span> : null;
  }
  if (event.action !== 'LOAN_NOTE_UPDATED') return null;
  const before = text(p?.before);
  const after = text(p?.after);
  if (!before && !after) return null;
  return (
    <>
      {before && <span className="note-quote note-quote--old"><del>{before}</del></span>}
      {after && <span className="note-quote">{after}</span>}
    </>
  );
}
