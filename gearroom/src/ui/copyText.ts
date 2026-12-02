/**
 * Copies `text` to the clipboard. `'manual'` when the Clipboard API is missing (plain http on a LAN) or refused
 * (permission blocked): the caller then selects the text for the person to copy by hand.
 */
export async function copyText(text: string): Promise<'copied' | 'manual'> {
  try {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return 'manual';
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'manual';
  }
}
