import type { Asset, GearState, Slot } from './types';

export function createSeed(): GearState {
  const slots: Slot[] = [];
  for (let level = 1; level <= 3; level++) {
    for (let slotIndex = 1; slotIndex <= 3; slotIndex++) {
      slots.push({ id: `A-${level}-${slotIndex}`, fixtureId: 'F-A', label: `A·${level}·${slotIndex}`, level, slotIndex });
    }
  }
  const asset = (id: string, name: string, category: Asset['category'], homeSlotId: string): Asset => ({
    id, assetCode: id, name, category, homeSlotId, lastSlotId: homeSlotId, status: 'AVAILABLE', version: 1,
  });
  return {
    users: [
      { id: 'u-admin', name: 'Ola', role: 'admin' },
      { id: 'u-member', name: 'Kuba', role: 'member' },
    ],
    fixtures: [{ id: 'F-A', type: 'shelf', label: 'REGAŁ A', x: -1, z: -2.6, rotation: 0, levels: 3, slotsPerLevel: 3 }],
    slots,
    assets: [
      asset('GR-0001', 'Sony FX3', 'camera', 'A-2-1'),
      asset('GR-0002', 'Sony FE 24-70 GM II', 'lens', 'A-2-2'),
      asset('GR-0003', 'Rode NTG5', 'microphone', 'A-1-3'),
    ],
    loans: [],
    issues: [],
    events: [],
  };
}
