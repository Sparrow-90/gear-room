/** Event/loan timestamp in the viewer's local time zone (Polish short date + time). */
export const formatTime = (iso: string) =>
  new Date(iso).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });

/** `dd.mm.rrrr` in the viewer's time zone. */
export const fullDate = (iso: string) =>
  new Date(iso).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric' });
