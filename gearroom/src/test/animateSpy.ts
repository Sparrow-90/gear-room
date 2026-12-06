import { vi, type Mock } from 'vitest';

export interface AnimCall { el: Element; frames: Keyframe[]; opts: KeyframeAnimationOptions; cancel: Mock }

/**
 * Replaces `Element.prototype.animate` (missing in jsdom) with a recorder. The animations never finish, so whatever
 * waits for `finished` stays in its in-between state. `restore()` puts the original (undefined) back.
 */
export function spyAnimate() {
  const original = Element.prototype.animate;
  const calls: AnimCall[] = [];
  Element.prototype.animate = vi.fn(function animate(this: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) {
    const cancel = vi.fn();
    calls.push({ el: this, frames, opts, cancel });
    return { cancel, finished: new Promise(() => {}) } as unknown as Animation;
  }) as unknown as typeof Element.prototype.animate;
  return {
    calls,
    restore: () => {
      Element.prototype.animate = original;
    },
  };
}

/** matchMedia stub: only the reduced-motion query matches, and only when `reduce`. */
export const stubReducedMotion = (reduce: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduce && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
