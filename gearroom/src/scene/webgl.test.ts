import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasWebGL } from './webgl';

describe('hasWebGL', () => {
  afterEach(() => vi.restoreAllMocks());

  it('returns false when the query string contains nowebgl', () => {
    expect(hasWebGL('?nowebgl')).toBe(false);
  });

  it('returns false without throwing when the browser has no WebGL (jsdom)', () => {
    // jsdom's getContext() returns null but prints "Not implemented" straight to the Node console,
    // which a console spy cannot catch; stub it with the same null result to keep test output clean.
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(() => hasWebGL('')).not.toThrow();
    expect(hasWebGL('')).toBe(false);
    expect(getContext).toHaveBeenCalledWith('webgl2');
    expect(getContext).toHaveBeenCalledWith('webgl');
  });

  it('returns false when creating a context throws', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(hasWebGL('')).toBe(false);
  });

  it('releases the probe context after a successful check', () => {
    const loseContext = vi.fn();
    const getExtension = vi.fn(() => ({ loseContext }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ getExtension } as never);
    expect(hasWebGL('')).toBe(true);
    expect(getExtension).toHaveBeenCalledWith('WEBGL_lose_context');
    expect(loseContext).toHaveBeenCalledOnce();
  });
});
