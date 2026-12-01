import { useSyncExternalStore } from 'react';

const mql = (query: string) => (typeof window !== 'undefined' ? window.matchMedia?.(query) : undefined);

/** Live `matchMedia` result; false where matchMedia is unavailable (jsdom, SSR). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const m = mql(query);
      m?.addEventListener('change', onChange);
      return () => m?.removeEventListener('change', onChange);
    },
    () => mql(query)?.matches ?? false,
    () => false,
  );
}
