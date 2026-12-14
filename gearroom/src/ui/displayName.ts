/**
 * For display only (never for stored or searched text): a hyphen between digits becomes a non-breaking hyphen
 * (U+2011), so a range in a model name („24-70”) never splits across lines as „24-” / „70”.
 */
export const noBreakHyphen = (s: string): string => s.replace(/(\d)-(?=\d)/g, '$1‑');
