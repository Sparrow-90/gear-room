import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REDUCED_MOTION_QUERY, prefersReducedMotion, useReducedMotion } from './useReducedMotion';

const stub = (reduce: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === REDUCED_MOTION_QUERY ? reduce : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

afterEach(() => vi.unstubAllGlobals());

describe('useReducedMotion', () => {
  it('false bez matchMedia (jsdom)', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(renderHook(() => useReducedMotion()).result.current).toBe(false);
    expect(prefersReducedMotion()).toBe(false);
  });

  it('true, gdy system ogranicza ruch', () => {
    stub(true);
    expect(renderHook(() => useReducedMotion()).result.current).toBe(true);
    expect(prefersReducedMotion()).toBe(true);
  });

  it('false przy pełnym ruchu', () => {
    stub(false);
    expect(renderHook(() => useReducedMotion()).result.current).toBe(false);
  });
});
