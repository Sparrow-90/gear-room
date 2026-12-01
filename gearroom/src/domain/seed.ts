import { slotsFor } from './fixtureTypes';
import type { Asset, Fixture, GearState } from './types';

export function createSeed(): GearState {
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
