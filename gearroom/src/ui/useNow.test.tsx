import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useNow } from './useNow';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 9, 14, 30));
});
afterEach(() => vi.useRealTimers());

describe('useNow', () => {
  it('przesuwa się co minutę', () => {
    const { result } = renderHook(() => useNow());
    const first = result.current.getTime();
    act(() => vi.advanceTimersByTime(60_000));
    expect(result.current.getTime() - first).toBe(60_000);
  });

  it('odświeża się, gdy karta wraca na wierzch', () => {
    const { result } = renderHook(() => useNow());
    const first = result.current.getTime();
    vi.setSystemTime(new Date(2026, 11, 9, 16, 0)); // the tab slept: timers were throttled
    act(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current.getTime() - first).toBe(90 * 60_000);
  });

  it('po odmontowaniu nie słucha', () => {
    const remove = vi.spyOn(document, 'removeEventListener');
    const { unmount } = renderHook(() => useNow());
    unmount();
    expect(remove).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
  });
});
