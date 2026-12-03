import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHoverDelay } from './tooltipModel';
import { useHoverTip } from './useHoverTip';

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
