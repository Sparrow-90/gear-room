import { describe, expect, it } from 'vitest';
import { createSeed } from './seed';
import { checkout, returnAsset } from './rules';
import { saveLayout, validateLayout } from './layout';
import type { Fixture, GearState, OpContext, RuleResult } from './types';

function ctx(actorId: string, opId: string): OpContext {
  let n = 0;
  return { actorId, now: '2026-01-01T10:00:00.000Z', operationId: opId, newId: () => `${opId}-id${++n}` };
}
function ok(r: RuleResult): GearState {
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`);
  return r.state;
}
const cabinet = (over: Partial<Fixture> = {}): Fixture => ({
  id: 'F-B', type: 'cabinet', prefix: 'B', label: 'Szafa B', x: 2.5, z: 0.25, rotation: 0, ...over,
});
const withCabinet = (s: GearState, over: Partial<Fixture> = {}) => [...s.fixtures, cabinet(over)];

describe('validateLayout', () => {
  it('seed nie ma problemów', () => {
    const s = createSeed();
    expect(validateLayout(s.fixtures, s)).toEqual([]);
  });

  it('nachodząca szafa → OVERLAP', () => {
    const s = createSeed();
    // F-A spans x -2..0, z -3..-2.5; this cabinet spans x -1..0, z -3..-2.5.
    const issues = validateLayout(withCabinet(s, { x: -0.5, z: -2.75 }), s);
    expect(issues).toEqual([{ code: 'OVERLAP', fixtureIds: ['F-A', 'F-B'] }]);
  });

  it('x=3.9 → OUT_OF_ROOM', () => {
    const s = createSeed();
    expect(validateLayout(withCabinet(s, { x: 3.9 }), s)).toEqual([{ code: 'OUT_OF_ROOM', fixtureId: 'F-B' }]);
  });

  it('stykające się krawędzie to nie problem', () => {
    const s = createSeed();
    // Cabinet x 0..1 touches F-A's right edge (x 0); a second one touches the right wall (x 4).
    const fixtures = [...withCabinet(s, { x: 0.5, z: -2.75 }), cabinet({ id: 'F-C', prefix: 'C', label: 'Szafa C', x: 3.5, z: -2.75 })];
    expect(validateLayout(fixtures, s)).toEqual([]);
  });

  it('pusta nazwa → EMPTY_NAME', () => {
    const s = createSeed();
    expect(validateLayout(withCabinet(s, { label: '   ' }), s)).toEqual([{ code: 'EMPTY_NAME', fixtureId: 'F-B' }]);
  });

  it('dwa „Regał A” → DUPLICATE_NAME', () => {
    const s = createSeed();
    expect(validateLayout(withCabinet(s, { label: ' Regał A ' }), s)).toEqual([
      { code: 'DUPLICATE_NAME', fixtureIds: ['F-A', 'F-B'] },
    ]);
  });

  it('usunięcie F-A ze sprzętem → REMOVED_WITH_ASSETS z GR-0001..3', () => {
    const s = createSeed();
    expect(validateLayout([], s)).toEqual([
      { code: 'REMOVED_WITH_ASSETS', fixtureId: 'F-A', assetIds: ['GR-0001', 'GR-0002', 'GR-0003'] },
    ]);
  });

  it('usunięcie modułu zajętego tylko przez lastSlotId zwróconego sprzętu → REMOVED_WITH_ASSETS', () => {
    let s = ok(saveLayout(createSeed(), withCabinet(createSeed()), 1, ctx('u-admin', 'op-1')));
    s = ok(checkout(s, 'GR-0001', ctx('u-member', 'op-2')));
    s = ok(returnAsset(s, 'GR-0001', { condition: 'OK', slotId: 'B-1-1' }, ctx('u-admin', 'op-3')));
    expect(s.assets.find((a) => a.id === 'GR-0001')!.homeSlotId).toBe('A-2-1');
    expect(validateLayout(s.fixtures.filter((f) => f.id !== 'F-B'), s)).toEqual([
      { code: 'REMOVED_WITH_ASSETS', fixtureId: 'F-B', assetIds: ['GR-0001'] },
    ]);
  });
});

describe('saveLayout', () => {
  it('członek → NOT_ADMIN', () => {
    const s = createSeed();
    expect(saveLayout(s, withCabinet(s), 1, ctx('u-member', 'op-1'))).toEqual({ ok: false, error: 'NOT_ADMIN' });
  });

  it('nieaktualna wersja → LAYOUT_CONFLICT', () => {
    const s = createSeed();
    expect(saveLayout(s, withCabinet(s), 0, ctx('u-admin', 'op-1'))).toEqual({ ok: false, error: 'LAYOUT_CONFLICT' });
  });

  it('niepoprawny układ → INVALID_LAYOUT', () => {
    const s = createSeed();
    expect(saveLayout(s, withCabinet(s, { x: 3.9 }), 1, ctx('u-admin', 'op-1'))).toEqual({ ok: false, error: 'INVALID_LAYOUT' });
  });

  it('dodanie szafy → 8 nowych slotów B-1-1…B-4-2, nextFixturePrefix C, wersja 2 i zdarzenie', () => {
    const seed = createSeed();
    const s = ok(saveLayout(seed, withCabinet(seed), 1, ctx('u-admin', 'op-1')));
    const bSlots = s.slots.filter((sl) => sl.fixtureId === 'F-B').map((sl) => sl.id);
    expect(bSlots).toEqual(['B-1-1', 'B-1-2', 'B-2-1', 'B-2-2', 'B-3-1', 'B-3-2', 'B-4-1', 'B-4-2']);
    expect(s.slots.filter((sl) => sl.fixtureId === 'F-A')).toEqual(seed.slots);
    expect(s.nextFixturePrefix).toBe('C');
    expect(s.layoutVersion).toBe(2);
    expect(s.fixtures.map((f) => f.id)).toEqual(['F-A', 'F-B']);
    expect(s.events).toEqual([{
      id: 'op-1-id1', actorId: 'u-admin', action: 'LAYOUT_SAVED', occurredAt: '2026-01-01T10:00:00.000Z', operationId: 'op-1',
      payload: { added: ['F-B'], removed: [], moved: [] },
    }]);
    // Input state is not mutated.
    expect(seed).toEqual(createSeed());
  });

  it('przesunięcie F-A zachowuje id slotów', () => {
    const seed = createSeed();
    const moved = seed.fixtures.map((f) => ({ ...f, x: 1, rotation: 0 as const }));
    const s = ok(saveLayout(seed, moved, 1, ctx('u-admin', 'op-1')));
    expect(s.slots).toEqual(seed.slots);
    expect(s.fixtures[0].x).toBe(1);
    expect(s.events[0].payload).toEqual({ added: [], removed: [], moved: ['F-A'] });
    expect(s.assets).toEqual(seed.assets);
  });

  it('usunięcie B, a potem dodanie nowego modułu → prefiks C', () => {
    let s = ok(saveLayout(createSeed(), withCabinet(createSeed()), 1, ctx('u-admin', 'op-1')));
    s = ok(saveLayout(s, s.fixtures.filter((f) => f.id !== 'F-B'), 2, ctx('u-admin', 'op-2')));
    expect(s.slots.some((sl) => sl.fixtureId === 'F-B')).toBe(false);
    expect(s.events[1].payload).toEqual({ added: [], removed: ['F-B'], moved: [] });
    expect(s.nextFixturePrefix).toBe('C');
    const p = s.nextFixturePrefix;
    s = ok(saveLayout(s, withCabinet(s, { id: `F-${p}`, prefix: p, label: 'Szafa C' }), 3, ctx('u-admin', 'op-3')));
    expect(s.fixtures.map((f) => f.id)).toEqual(['F-A', 'F-C']);
    expect(s.slots.filter((sl) => sl.fixtureId === 'F-C')[0].id).toBe('C-1-1');
    expect(s.nextFixturePrefix).toBe('D');
    expect(s.layoutVersion).toBe(4);
  });

  it('ten sam operationId → duplicate: true', () => {
    const seed = createSeed();
    const s = ok(saveLayout(seed, withCabinet(seed), 1, ctx('u-admin', 'op-1')));
    const r = saveLayout(s, withCabinet(seed), 1, ctx('u-admin', 'op-1'));
    expect(r).toEqual({ ok: true, state: s, duplicate: true });
  });
});
