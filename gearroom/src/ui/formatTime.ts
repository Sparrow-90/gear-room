/** Event/loan timestamp in the viewer's local time zone (Polish short date + time). */
export const formatTime = (iso: string) =>
  new Date(iso).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });
