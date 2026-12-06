import { afterEach, describe, expect, it, vi } from 'vitest';
import { play } from './play';

const original = Element.prototype.animate;
afterEach(() => { Element.prototype.animate = original; });

describe('play', () => {
  it('returns null when the engine rejects a pseudo-element animation', () => {
    Element.prototype.animate = vi.fn(() => { throw new SyntaxError('bad pseudo'); }) as unknown as typeof Element.prototype.animate;
    expect(play(document.createElement('dialog'), [{ opacity: 0 }, { opacity: 1 }], { duration: 100, pseudoElement: '::backdrop' })).toBeNull();
  });

  it('does not hide other animation errors', () => {
    Element.prototype.animate = vi.fn(() => { throw new TypeError('bad keyframes'); }) as unknown as typeof Element.prototype.animate;
    expect(() => play(document.createElement('div'), [{ opacity: 0 }, { opacity: 1 }], { duration: 100 })).toThrow(TypeError);
  });

  it('passes the pseudo-element through', () => {
    const animate = vi.fn(() => ({}) as Animation);
    Element.prototype.animate = animate as unknown as typeof Element.prototype.animate;
    play(document.createElement('dialog'), [{ opacity: 0 }, { opacity: 1 }], { duration: 100, pseudoElement: '::backdrop' });
    expect(animate).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ pseudoElement: '::backdrop' }));
  });
});
