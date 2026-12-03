import { describe, expect, it } from 'vitest';
import { checkout } from '../domain/rules';
import { createSeed } from '../domain/seed';
import type { GearState } from '../domain/types';
import { createHoverDelay, gearTooltip, tooltipPlacement } from './gearTooltip.ts';

function checkedOutByKuba(): GearState {
  let n = 0;
  const r = checkout(createSeed(), 'GR-0001', {
    actorId: 'u-member', now: '2026-01-01T10:00:00.000Z', operationId: 'op-1', newId: () => `op-1-id${++n}`,
  });
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

describe('gearTooltip', () => {
  it('available gear: name, code · slot, status label, no holder', () => {
    expect(gearTooltip(createSeed(), 'GR-0001')).toEqual({
      name: 'Sony FX3', meta: 'GR-0001 · A·2·1', status: 'Dostępny', checkedOut: false,
    });
  });

  it('checked-out gear names who has it', () => {
    expect(gearTooltip(checkedOutByKuba(), 'GR-0001')).toEqual({
      name: 'Sony FX3', meta: 'GR-0001 · A·2·1', status: 'Pobrany', checkedOut: true, holder: 'Kuba',
    });
  });

  it('gear without a home slot shows only its code; unknown id gives nothing', () => {
    const seed = createSeed();
    const data = { ...seed, assets: seed.assets.map((a) => (a.id === 'GR-0001' ? { ...a, homeSlotId: null } : a)) };
    expect(gearTooltip(data, 'GR-0001')?.meta).toBe('GR-0001');
    expect(gearTooltip(seed, 'nope')).toBeUndefined();
  });
});

describe('tooltipPlacement', () => {
  const tip = { w: 180, h: 60 };
  it('prefers above the anchor', () => {
    expect(tooltipPlacement({ x: 200, y: 100 }, tip, { w: 800, h: 600 })).toBe('top');
  });
  it('flips below near the top edge', () => {
    expect(tooltipPlacement({ x: 200, y: 30 }, tip, { w: 800, h: 600 })).toBe('bottom');
  });
  it('goes to the side when neither above nor below fits', () => {
    expect(tooltipPlacement({ x: 790, y: 30 }, tip, { w: 800, h: 80 })).toBe('left');
    expect(tooltipPlacement({ x: 10, y: 30 }, tip, { w: 800, h: 80 })).toBe('right');
  });
  it('falls back to above when nothing fits', () => {
    expect(tooltipPlacement({ x: 50, y: 30 }, tip, { w: 100, h: 50 })).toBe('top');
  });
});

describe('createHoverDelay', () => {
  it('waits for the first tooltip, opens the next one at once while warm', () => {
    let t = 0;
    const d = createHoverDelay({ now: () => t });
    expect(d.open()).toBe(300);
    t = 1000;
    d.close();
    t = 1100;
    expect(d.open()).toBe(0);
    t = 1400;
    expect(d.open()).toBe(300);
  });
});
