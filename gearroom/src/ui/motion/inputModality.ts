/**
 * Was the change that is being rendered now started from the keyboard? Keyboard actions are instant (no motion):
 * e.g. Enter on a list row or in the search box selecting an asset. A key press counts until the next pointer press
 * and for KEY_WINDOW ms (a later async result, like a realtime reload, is not a keyboard action).
 */
const KEY_WINDOW = 400;
let lastKey = -Infinity;
let lastPointer = -Infinity;

if (typeof document !== 'undefined') {
  document.addEventListener('keydown', () => { lastKey = performance.now(); }, true);
  const pointer = () => { lastPointer = performance.now(); };
  document.addEventListener('pointerdown', pointer, true);
  document.addEventListener('mousedown', pointer, true);
}

export function wasKeyboardAction(): boolean {
  return lastKey > lastPointer && performance.now() - lastKey < KEY_WINDOW;
}

/** A click with `detail === 0` (Enter/Space on a button) is a keyboard action even without a seen key press. */
export function noteKeyboardAction(): void {
  lastKey = performance.now();
  lastPointer = -Infinity;
}

/** Tests: forget earlier key presses. */
export function resetInputModality(): void {
  lastKey = -Infinity;
  lastPointer = -Infinity;
}
