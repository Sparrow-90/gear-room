import { slotsFor } from './fixtureTypes';
import type { Asset, Fixture, GearState } from './types';

/** Smallest demo state: the Studio A shelf F-A with three assets; the base of `createSeed` (and of tests that need no box). */
export function createShelfSeed(): GearState {
  const shelf: Fixture = { id: 'F-A', type: 'shelf', prefix: 'A', label: 'REGAŁ A', x: -1, z: -2.75, rotation: 0 };
  const asset = (id: string, name: string, category: Asset['category'], homeSlotId: string): Asset => ({
    id, assetCode: id, name, category, homeSlotId, lastSlotId: homeSlotId, status: 'AVAILABLE', version: 1,
  });
  return {
    users: [
      { id: 'u-admin', name: 'Ola', role: 'admin' },
      { id: 'u-member', name: 'Kuba', role: 'member' },
    ],
    fixtures: [shelf],
    slots: slotsFor(shelf),
    assets: [
      asset('GR-0001', 'Sony FX3', 'camera', 'A-2-1'),
      asset('GR-0002', 'Sony FE 24-70 GM II', 'lens', 'A-2-2'),
      asset('GR-0003', 'Rode NTG5', 'microphone', 'A-1-3'),
    ],
    loans: [],
    issues: [],
    events: [],
    layoutVersion: 1,
    nextFixturePrefix: 'B',
  };
}

/**
 * Demo state of the app: the shelf seed plus a floor stand box B (back right corner) holding a tripod. Tripods and
 * light stands may not sit on a shelf, so the demo keeps them in the box.
 */
export function createSeed(): GearState {
  const base = createShelfSeed();
  const box: Fixture = { id: 'F-B', type: 'stand_box', prefix: 'B', label: 'BOX B', x: 3.5, z: 2.75, rotation: 0 };
  const tripod: Asset = {
    id: 'GR-0004', assetCode: 'GR-0004', name: 'Manfrotto 055', category: 'tripod', homeSlotId: 'B-1-1', lastSlotId: 'B-1-1', status: 'AVAILABLE', version: 1,
  };
  return {
    ...base,
    fixtures: [...base.fixtures, box],
    slots: [...base.slots, ...slotsFor(box)],
    assets: [...base.assets, tripod],
    nextFixturePrefix: 'C',
  };
}
