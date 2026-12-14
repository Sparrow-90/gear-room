/** Escape inside a form field belongs to the field; closing a panel / sheet there would discard the form. */
export function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.matches('input, textarea, select') || target.isContentEditable;
}
