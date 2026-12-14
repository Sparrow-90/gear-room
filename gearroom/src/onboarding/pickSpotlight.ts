import type { View } from '../store/useGearStore';

export type SpotlightTarget = 'build' | 'list';

/** „Tryb budowy” only where it is on screen right now (admin, desktop, EXPLORE, not building); otherwise the LISTA tab. */
export function pickSpotlight(c: { role: 'admin' | 'member'; isMobile: boolean; view: View; building: boolean }): SpotlightTarget {
  return c.role === 'admin' && !c.isMobile && c.view === 'explore' && !c.building ? 'build' : 'list';
}
