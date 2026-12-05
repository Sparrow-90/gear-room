import { describe, expect, it } from 'vitest';
import { createShelfSeed as createSeed } from './seed';
import { checkout, returnAsset } from './rules';
import { saveLayout, validateLayout } from './layout';
import { createAsset } from './catalog';
import { snapCenter } from './fixtureTypes';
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

  describe('tablica (NOT_ON_WALL)', () => {
    const peg = (over: Partial<Fixture> = {}): Fixture => {
      const f: Fixture = { id: 'F-P', type: 'pegboard', prefix: 'P', label: 'Tablica P', x: 0.6, z: -2.9, rotation: 0, ...over };
      return { ...f, ...snapCenter(f.type, f.rotation, f.x, f.z) };
    };

    it('przy ścianie → brak problemów; w pokoju → NOT_ON_WALL', () => {
      const s = createSeed();
      expect(validateLayout([...s.fixtures, peg()], s)).toEqual([]);
      expect(validateLayout([...s.fixtures, peg({ rotation: 90, x: -3.9, z: 0.6 })], s)).toEqual([]);
      expect(validateLayout([...s.fixtures, peg({ z: 0.1 })], s)).toEqual([{ code: 'NOT_ON_WALL', fixtureId: 'F-P' }]);
    });
  });

  describe('wieszak (NOT_ON_WALL)', () => {
    const hanger = (over: Partial<Fixture> = {}): Fixture => {
      const f: Fixture = { id: 'F-H', type: 'hanger', prefix: 'H', label: 'WIESZAK H', x: 1.25, z: -2.85, rotation: 0, ...over };
      return { ...f, ...snapCenter(f.type, f.rotation, f.x, f.z) };
    };

    it('przy tylnej ścianie (rotation 0) i przy lewej (rotation 90) → brak problemów', () => {
      const s = createSeed();
      expect(validateLayout([...s.fixtures, hanger()], s)).toEqual([]);
      expect(validateLayout([...s.fixtures, hanger({ rotation: 90, x: -3.85, z: 0.25 })], s)).toEqual([]);
    });

    it('na środku pokoju albo przy złej rotacji → NOT_ON_WALL', () => {
      const s = createSeed();
      expect(validateLayout([...s.fixtures, hanger({ z: 0.15 })], s)).toEqual([{ code: 'NOT_ON_WALL', fixtureId: 'F-H' }]);
      expect(validateLayout([...s.fixtures, hanger({ rotation: 180 })], s)).toEqual([{ code: 'NOT_ON_WALL', fixtureId: 'F-H' }]);
      expect(validateLayout([...s.fixtures, hanger({ rotation: 270, x: -3.85, z: 0.25 })], s)).toEqual([{ code: 'NOT_ON_WALL', fixtureId: 'F-H' }]);
    });

    it('kolejność dla jednego mebla: OUT_OF_ROOM → NOT_ON_WALL → EMPTY_NAME', () => {
      const s = createSeed();
      expect(validateLayout([...s.fixtures, hanger({ z: 3.15, label: ' ' })], s)).toEqual([
        { code: 'OUT_OF_ROOM', fixtureId: 'F-H' },
        { code: 'NOT_ON_WALL', fixtureId: 'F-H' },
        { code: 'EMPTY_NAME', fixtureId: 'F-H' },
      ]);
    });

    it('saveLayout z wieszakiem poza ścianą → INVALID_LAYOUT', () => {
      const s = createSeed();
      expect(saveLayout(s, [...s.fixtures, hanger({ z: 0.15 })], s.layoutVersion, ctx('u-admin', 'op-1'))).toEqual({ ok: false, error: 'INVALID_LAYOUT' });
      expect(saveLayout(s, [...s.fixtures, hanger()], s.layoutVersion, ctx('u-admin', 'op-1')).ok).toBe(true);
    });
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

describe('validateLayout — obrót i sprzęt z katalogu', () => {
  it('szafa obrócona o 90° nachodzi na F-A tylko po obrocie', () => {
    const s = createSeed();
    // At 0° the cabinet spans z -2.5..-2 (touches F-A); at 90° it spans x -0.5..0, z -2.75..-1.75 (overlaps).
    expect(validateLayout(withCabinet(s, { x: -0.25, z: -2.25 }), s)).toEqual([]);
    expect(validateLayout(withCabinet(s, { x: -0.25, z: -2.25, rotation: 90 }), s)).toEqual([
      { code: 'OVERLAP', fixtureIds: ['F-A', 'F-B'] },
    ]);
  });

  it('obrócony moduł stykający się ze ścianą jest poprawny', () => {
    const s = createSeed();
    // 90°: footprint 0.5 × 1, x 3.5..4 touches the right wall.
    expect(validateLayout(withCabinet(s, { x: 3.75, z: 0, rotation: 270 }), s)).toEqual([]);
    expect(validateLayout(withCabinet(s, { x: 4, z: 0, rotation: 270 }), s)).toEqual([{ code: 'OUT_OF_ROOM', fixtureId: 'F-B' }]);
  });

  it('REMOVED_WITH_ASSETS podaje id (nie kody) sprzętu utworzonego przez createAsset', () => {
    let s = ok(saveLayout(createSeed(), withCabinet(createSeed()), 1, ctx('u-admin', 'op-1')));
    s = ok(createAsset(s, { name: 'Aputure', category: 'light', homeSlotId: 'B-2-1' }, ctx('u-admin', 'op-2')));
    const created = s.assets.at(-1)!;
    expect(created.assetCode).toBe('GR-0004');
    expect(validateLayout(s.fixtures.filter((f) => f.id !== 'F-B'), s)).toEqual([
      { code: 'REMOVED_WITH_ASSETS', fixtureId: 'F-B', assetIds: [created.id] },
    ]);
    expect(created.id).toBe('op-2-id1');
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
      payload: { added: ['F-B'], removed: [], moved: [], renamed: [] },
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
    expect(s.events[0].payload).toEqual({ added: [], removed: [], moved: ['F-A'], renamed: [] });
    expect(s.assets).toEqual(seed.assets);
  });

  it('usunięcie B, a potem dodanie nowego modułu → prefiks C', () => {
    let s = ok(saveLayout(createSeed(), withCabinet(createSeed()), 1, ctx('u-admin', 'op-1')));
    s = ok(saveLayout(s, s.fixtures.filter((f) => f.id !== 'F-B'), 2, ctx('u-admin', 'op-2')));
    expect(s.slots.some((sl) => sl.fixtureId === 'F-B')).toBe(false);
    expect(s.events[1].payload).toEqual({ added: [], removed: ['F-B'], moved: [], renamed: [] });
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
  it('przesunięcie i obrót F-A zachowuje id slotów', () => {
    const seed = createSeed();
    const s = ok(saveLayout(seed, [{ ...seed.fixtures[0], x: -3.75, z: 0, rotation: 90 }], 1, ctx('u-admin', 'op-1')));
    expect(s.slots).toEqual(seed.slots);
    expect(s.events[0].payload).toEqual({ added: [], removed: [], moved: ['F-A'], renamed: [] });
  });

  describe('strażnik tożsamości modułów → INVALID_LAYOUT', () => {
    const save = (s: GearState, fixtures: Fixture[]) => saveLayout(s, fixtures, s.layoutVersion, ctx('u-admin', 'op-x'));
    const invalid = { ok: false, error: 'INVALID_LAYOUT' };

    it('powtórzone id w drafcie', () => {
      const s = createSeed();
      expect(save(s, [...s.fixtures, { ...s.fixtures[0], label: 'Regał A2', x: 2, z: 0 }])).toEqual(invalid);
    });

    it('id niezgodne z prefiksem (nowy moduł z prefiksem A)', () => {
      const s = createSeed();
      expect(save(s, withCabinet(s, { prefix: 'A' }))).toEqual(invalid);
      expect(save(s, withCabinet(s, { id: 'F-X', prefix: 'A' }))).toEqual(invalid);
    });

    it('nowy moduł z prefiksem poniżej nextFixturePrefix (ponowne użycie usuniętego B)', () => {
      let s = ok(saveLayout(createSeed(), withCabinet(createSeed()), 1, ctx('u-admin', 'op-1')));
      s = ok(saveLayout(s, s.fixtures.filter((f) => f.id !== 'F-B'), 2, ctx('u-admin', 'op-2')));
      expect(save(s, withCabinet(s))).toEqual(invalid);
    });

    it('istniejący moduł zmienia typ lub prefiks', () => {
      const s = createSeed();
      expect(save(s, [{ ...s.fixtures[0], type: 'cabinet' }])).toEqual(invalid);
      expect(save(s, [{ ...s.fixtures[0], prefix: 'Z' }])).toEqual(invalid);
    });

    it('nowy moduł z prefiksem powyżej licznika jest dozwolony, licznik przeskakuje dalej', () => {
      const s = createSeed();
      const r = ok(save(s, withCabinet(s, { id: 'F-D', prefix: 'D' })));
      expect(r.nextFixturePrefix).toBe('E');
    });
  });

  describe('strażnik kształtu modułów → INVALID_LAYOUT', () => {
    const save = (s: GearState, fixtures: Fixture[]) => saveLayout(s, fixtures, s.layoutVersion, ctx('u-admin', 'op-x'));
    const invalid = { ok: false, error: 'INVALID_LAYOUT' };
    const bad = (over: Record<string, unknown>) => cabinet(over as Partial<Fixture>);

    it('prefiks spoza A–Z (małe litery)', () => {
      const s = createSeed();
      expect(save(s, [...s.fixtures, bad({ id: 'F-b', prefix: 'b' })])).toEqual(invalid);
    });

    it('prefiks, który nie jest napisem', () => {
      const s = createSeed();
      expect(save(s, [...s.fixtures, bad({ id: 'F-B', prefix: ['B'] })])).toEqual(invalid);
    });

    it('nieznany typ modułu', () => {
      const s = createSeed();
      expect(save(s, [...s.fixtures, bad({ type: 'sofa' })])).toEqual(invalid);
      expect(save(s, [...s.fixtures, bad({ type: 'toString' })])).toEqual(invalid);
    });

    it('obrót spoza 0/90/180/270', () => {
      const s = createSeed();
      expect(save(s, [...s.fixtures, bad({ rotation: 45 })])).toEqual(invalid);
    });

    it('pozycja nieskończona lub NaN', () => {
      const s = createSeed();
      expect(save(s, [...s.fixtures, bad({ x: Number.NaN })])).toEqual(invalid);
      expect(save(s, [...s.fixtures, bad({ z: Number.POSITIVE_INFINITY })])).toEqual(invalid);
      expect(save(s, [...s.fixtures, bad({ x: '2.5' })])).toEqual(invalid);
    });

    it('pozycja poza siatką', () => {
      const s = createSeed();
      expect(save(s, [...s.fixtures, bad({ x: 2.6 })])).toEqual(invalid);
    });

    it('etykieta, która nie jest napisem', () => {
      const s = createSeed();
      expect(save(s, [...s.fixtures, bad({ label: 5 })])).toEqual(invalid);
    });
  });

  it('kilka nowych modułów w jednym zapisie dostaje kolejne prefiksy', () => {
    const seed = createSeed();
    const fixtures = [
      ...seed.fixtures,
      cabinet({ x: 0.5, z: -2.75 }),
      cabinet({ id: 'F-C', prefix: 'C', label: 'Szafa C', x: 1.5, z: -2.75 }),
      cabinet({ id: 'F-D', prefix: 'D', label: 'Szafa D', x: 2.5, z: -2.75 }),
    ];
    const s = ok(saveLayout(seed, fixtures, 1, ctx('u-admin', 'op-1')));
    expect(s.nextFixturePrefix).toBe('E');
    expect(s.events[0].payload).toEqual({ added: ['F-B', 'F-C', 'F-D'], removed: [], moved: [], renamed: [] });
    for (const p of ['B', 'C', 'D']) {
      expect(s.slots.filter((sl) => sl.fixtureId === `F-${p}`).map((sl) => sl.id)).toHaveLength(8);
      expect(s.slots.some((sl) => sl.id === `${p}-1-1`)).toBe(true);
    }
  });

  it('zapis bez zmian → ok, ten sam stan, bez zdarzenia i wersji', () => {
    const seed = createSeed();
    const r = saveLayout(seed, seed.fixtures.map((f) => ({ ...f })), 1, ctx('u-admin', 'op-1'));
    expect(r).toEqual({ ok: true, state: seed });
    expect(r.ok && r.state).toBe(seed);
  });

  it('zmiana samej nazwy trafia do renamed (porównanie po przycięciu)', () => {
    const seed = createSeed();
    const trimmedSame = saveLayout(seed, [{ ...seed.fixtures[0], label: ' REGAŁ A ' }], 1, ctx('u-admin', 'op-1'));
    expect(trimmedSame.ok && trimmedSame.state).toBe(seed);
    const s = ok(saveLayout(seed, [{ ...seed.fixtures[0], label: ' Regał główny ' }], 1, ctx('u-admin', 'op-2')));
    expect(s.layoutVersion).toBe(2);
    expect(s.fixtures[0].label).toBe('Regał główny');
    expect(s.events[0].payload).toEqual({ added: [], removed: [], moved: [], renamed: ['F-A'] });
  });
});
