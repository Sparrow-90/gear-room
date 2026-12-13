import { describe, expect, it } from 'vitest';
import { pickSpotlight } from './pickSpotlight';

const base = { role: 'admin', isMobile: false, view: 'explore', building: false } as const;

describe('pickSpotlight', () => {
  it('admin + desktop + explore + not building → build', () => {
    expect(pickSpotlight(base)).toBe('build');
  });
  it.each([
    ['member', { role: 'member' }],
    ['mobile', { isMobile: true }],
    ['list view', { view: 'list' }],
    ['activity view', { view: 'activity' }],
    ['team view', { view: 'team' }],
    ['building', { building: true }],
  ] as const)('%s → list', (_n, patch) => {
    expect(pickSpotlight({ ...base, ...patch })).toBe('list');
  });
});
