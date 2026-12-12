/**
 * One-shot request to focus a card's heading when it opens. A control that replaces itself with a card (a row in
 * „Stan magazynu”) asks for it, so focus does not fall to <body>; other ways of opening a card (list rows, search)
 * keep their own focus handling.
 */
let pending: string | null = null;

/** Ask the card opened next for `key` (e.g. `asset:GR-0001`) to focus its heading. */
export function requestCardFocus(key: string): void {
  pending = key;
}

/** True once if the card for `key` was asked to take focus (the request is consumed). */
export function takeCardFocus(key: string): boolean {
  if (pending !== key) return false;
  pending = null;
  return true;
}
