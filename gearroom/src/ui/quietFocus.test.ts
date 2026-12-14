import { afterEach, describe, expect, it } from 'vitest';
import { focusOnOpen, resetQuietFocusForTests } from './quietFocus';

afterEach(() => { document.body.innerHTML = ''; resetQuietFocusForTests(); });

const button = () => { const b = document.createElement('button'); document.body.appendChild(b); return b; };

describe('focusOnOpen', () => {
  it('after a pointer (or no input): focuses the button quietly, no ring', () => {
    const b = button();
    focusOnOpen(b);
    expect(b).toHaveFocus();
    expect(b).toHaveAttribute('data-quiet-focus');
  });

  it('the next key press brings the ring back', () => {
    const b = button();
    focusOnOpen(b);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    expect(b).not.toHaveAttribute('data-quiet-focus');
  });

  it('opened from the keyboard: normal focus with ring', () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    const b = button();
    focusOnOpen(b);
    expect(b).not.toHaveAttribute('data-quiet-focus');
  });

  it('text fields are never quiet; blur clears the mark', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    focusOnOpen(input);
    expect(input).not.toHaveAttribute('data-quiet-focus');
    const b = button();
    document.dispatchEvent(new PointerEvent('pointerdown'));
    focusOnOpen(b);
    b.blur();
    expect(b).not.toHaveAttribute('data-quiet-focus');
  });
});
