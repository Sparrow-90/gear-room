import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHoverDelay } from './tooltipModel';
import { DURATION } from '../ui/motion/tokens';
import { useHoverTip, useTipPresence } from './useHoverTip';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const setup = (delay = createHoverDelay({ now: () => Date.now() })) => renderHook(() => useHoverTip(true, delay));

describe('useHoverTip', () => {
  it('shows after the delay and hides when the pointer leaves', () => {
    const { result } = setup();
    act(() => result.current.hoverIn());
    act(() => { vi.advanceTimersByTime(299); });
    expect(result.current.tip).toBeNull();
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current.tip).toEqual({ instant: false });
    act(() => { result.current.hoverOut(); vi.advanceTimersByTime(0); });
    expect(result.current.tip).toBeNull();
  });

  it('keeps the tooltip when the pointer crosses from one mesh of the model to another (out → over in one tick)', () => {
    const { result } = setup();
    act(() => { result.current.hoverIn(); vi.advanceTimersByTime(300); });
    act(() => { result.current.hoverOut(); result.current.hoverIn(); });
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current.tip).toEqual({ instant: false });
  });

  it('does not restart the delay on a mesh boundary before the tooltip shows', () => {
    const { result } = setup();
    act(() => { result.current.hoverIn(); vi.advanceTimersByTime(200); });
    act(() => { result.current.hoverOut(); result.current.hoverIn(); });
    act(() => { vi.advanceTimersByTime(100); });
    expect(result.current.tip).toEqual({ instant: false });
  });

  it('opens the neighbouring item at once after one tooltip was shown', () => {
    const delay = createHoverDelay({ now: () => Date.now() });
    const a = setup(delay);
    const b = setup(delay);
    act(() => { a.result.current.hoverIn(); vi.advanceTimersByTime(300); });
    act(() => { a.result.current.hoverOut(); b.result.current.hoverIn(); });
    act(() => { vi.advanceTimersByTime(0); });
    expect(a.result.current.tip).toBeNull();
    expect(b.result.current.tip).toEqual({ instant: true });
  });

  it('shows nothing while disabled, and drops pending timers on unmount', () => {
    const delay = createHoverDelay();
    const off = renderHook(() => useHoverTip(false, delay));
    act(() => { off.result.current.hoverIn(); vi.advanceTimersByTime(500); });
    expect(off.result.current.tip).toBeNull();
    const on = setup(delay);
    act(() => on.result.current.hoverIn());
    on.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('useTipPresence (exit of the hover tooltip)', () => {
  const setupWithExit = (delay: ReturnType<typeof createHoverDelay>) => renderHook(() => {
    const h = useHoverTip(true, delay);
    return { ...h, shown: useTipPresence(h.tip, delay) };
  });

  it('keeps a leaving tooltip for --d-tip-exit, then drops it', () => {
    const { result } = setupWithExit(createHoverDelay({ now: () => Date.now() }));
    act(() => { result.current.hoverIn(); vi.advanceTimersByTime(300); });
    expect(result.current.shown).toEqual({ instant: false, leaving: false });
    act(() => { result.current.hoverOut(); vi.advanceTimersByTime(0); });
    expect(result.current.shown).toEqual({ instant: false, leaving: true });
    act(() => { vi.advanceTimersByTime(DURATION['tip-exit'] - 1); });
    expect(result.current.shown).not.toBeNull();
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current.shown).toBeNull();
  });

  it('a neighbour taking over (same dispatch) drops the old tooltip at once: never two', () => {
    const delay = createHoverDelay({ now: () => Date.now() });
    const a = setupWithExit(delay);
    const b = setupWithExit(delay);
    act(() => { a.result.current.hoverIn(); vi.advanceTimersByTime(300); });
    act(() => { a.result.current.hoverOut(); b.result.current.hoverIn(); });
    act(() => { vi.advanceTimersByTime(0); });
    expect(a.result.current.shown).toBeNull();
    expect(b.result.current.shown).toEqual({ instant: true, leaving: false });
  });

  it('a neighbour hovered while the old one fades out removes it', () => {
    const delay = createHoverDelay({ now: () => Date.now() });
    const a = setupWithExit(delay);
    const b = setupWithExit(delay);
    act(() => { a.result.current.hoverIn(); vi.advanceTimersByTime(300); });
    act(() => { a.result.current.hoverOut(); vi.advanceTimersByTime(0); });
    expect(a.result.current.shown?.leaving).toBe(true);
    act(() => { vi.advanceTimersByTime(40); b.result.current.hoverIn(); });
    expect(a.result.current.shown).toBeNull();
    act(() => { vi.advanceTimersByTime(0); });
    expect(b.result.current.shown).toEqual({ instant: true, leaving: false });
  });

  it('coming back to the same gear while it fades out shows it again', () => {
    const { result } = setupWithExit(createHoverDelay({ now: () => Date.now() }));
    act(() => { result.current.hoverIn(); vi.advanceTimersByTime(300); });
    act(() => { result.current.hoverOut(); vi.advanceTimersByTime(0); });
    act(() => { vi.advanceTimersByTime(30); result.current.hoverIn(); vi.advanceTimersByTime(0); });
    expect(result.current.shown).toEqual({ instant: true, leaving: false });
    act(() => { vi.advanceTimersByTime(500); });
    expect(result.current.shown).toEqual({ instant: true, leaving: false });
  });

  it('reduced motion: no exit, the tooltip goes at once', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }));
    try {
      const { result } = setupWithExit(createHoverDelay({ now: () => Date.now() }));
      act(() => { result.current.hoverIn(); vi.advanceTimersByTime(300); });
      act(() => { result.current.hoverOut(); vi.advanceTimersByTime(0); });
      expect(result.current.shown).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
