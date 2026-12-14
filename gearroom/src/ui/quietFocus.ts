/**
 * Focus moved by the app when something opens (a dialog, the account menu, the spotlight tip, a panel) keeps Enter and
 * the arrows working, but browsers may draw the focus ring for it even though nobody used the keyboard: Safari does
 * whenever focus was on <body> (clicking a button there does not focus it), and every browser does on a page that
 * opened without any interaction. `focusOnOpen` hides that ring (data-quiet-focus, see globals.css) unless the last
 * input was a key press, and shows it again on the next key press, so keyboard users still see where they are.
 * Text fields are focused normally: their ring and caret are what you type into.
 */
let lastInput: 'keyboard' | 'pointer' | null = null;
let listening = false;

const QUIET = 'data-quiet-focus';

function listen(): void {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    lastInput = 'keyboard';
    document.querySelectorAll(`[${QUIET}]`).forEach((el) => el.removeAttribute(QUIET));
  }, true);
  document.addEventListener('pointerdown', () => { lastInput = 'pointer'; }, true);
}
listen();

const isTextField = (el: HTMLElement) =>
  el instanceof HTMLTextAreaElement ||
  el instanceof HTMLSelectElement ||
  (el instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'reset'].includes(el.type));

export function focusOnOpen(el: HTMLElement | null | undefined, options?: FocusOptions): void {
  if (!el) return;
  if (lastInput !== 'keyboard' && !isTextField(el)) {
    el.setAttribute(QUIET, '');
    el.addEventListener('blur', () => el.removeAttribute(QUIET), { once: true });
  }
  el.focus(options);
}

/** Tests only: forget the last input. */
export function resetQuietFocusForTests(): void { lastInput = null; }
