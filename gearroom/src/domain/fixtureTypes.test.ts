import { describe, expect, it } from 'vitest';
import { CATEGORIES, categoryLabel } from './categories';
import { FIXTURE_TYPES, footprint, nextPrefix, slotsFor, snapToGrid } from './fixtureTypes';
import { createShelfSeed as createSeed } from './seed';

describe('FIXTURE_TYPES', () => {
  it('opisuje cztery typy modułów z wymiarami i poziomami', () => {
    expect(FIXTURE_TYPES.shelf).toMatchObject({ width: 2, depth: 0.5, height: 2.1, levels: 3, slotsPerLevel: 3, levelHeights: [0.35, 1.0, 1.65] });
    expect(FIXTURE_TYPES.cabinet).toMatchObject({ width: 1, depth: 0.5, height: 2.0, levels: 4, slotsPerLevel: 2 });
    expect(FIXTURE_TYPES.table).toMatchObject({ width: 1.5, depth: 1, height: 0.75, levels: 1, slotsPerLevel: 3, levelHeights: [0.75] });
    expect(FIXTURE_TYPES.case).toMatchObject({ width: 1, depth: 0.5, height: 0.35, levels: 1, slotsPerLevel: 2, levelHeights: [0.35] });
    for (const spec of Object.values(FIXTURE_TYPES)) expect(spec.levelHeights).toHaveLength(spec.levels);
  });

  it('wieszak: listwa 1,5 m na 1,9 m, wysięg 0,3 m, 6 haczyków', () => {
    expect(FIXTURE_TYPES.hanger).toMatchObject({
      type: 'hanger', label: 'Wieszak', width: 1.5, depth: 0.3, levels: 1, slotsPerLevel: 6, levelHeights: [1.9], mount: 'hook',
    });
  });

  it('tablica: płyta 1,2 m, 2 rzędy po 4 kołki, mebel ścienny', () => {
    expect(FIXTURE_TYPES.pegboard).toMatchObject({
      type: 'pegboard', label: 'Tablica', width: 1.2, depth: 0.2, height: 1.85, levels: 2, slotsPerLevel: 4, levelHeights: [1.32, 1.76], mount: 'peg',
    });
    expect(Object.values(FIXTURE_TYPES).filter((t) => t.wallMounted).map((t) => t.type)).toEqual(['hanger', 'pegboard']);
  });

  it('pozostałe typy mają miejsca-półki', () => {
    for (const t of ['shelf', 'cabinet', 'table', 'case'] as const) expect(FIXTURE_TYPES[t].mount, t).toBe('shelf');
  });
});

describe('footprint', () => {
  it('regał przy obrocie 0: szerokość wzdłuż x', () => {
    expect(footprint({ type: 'shelf', x: -1, z: -2.75, rotation: 0 })).toEqual({ minX: -2, maxX: 0, minZ: -3, maxZ: -2.5 });
  });

  it('regał przy obrocie 90: szerokość i głębokość zamienione', () => {
    expect(footprint({ type: 'shelf', x: 1, z: 0, rotation: 90 })).toEqual({ minX: 0.75, maxX: 1.25, minZ: -1, maxZ: 1 });
  });
});

describe('snapToGrid', () => {
  it('przyciąga krawędzie śladu do siatki 0,5 m', () => {
    expect(snapToGrid({ type: 'shelf', x: -1, z: -2.6, rotation: 0 })).toEqual({ x: -1, z: -2.75 });
    expect(snapToGrid({ type: 'table', x: 0.1, z: 0.2, rotation: 90 })).toEqual({ x: 0, z: 0.25 });
  });
});

describe('slotsFor', () => {
  it('dla F-A daje 9 slotów o id z seeda', () => {
    const seed = createSeed();
    const slots = slotsFor(seed.fixtures[0]);
    expect(slots).toHaveLength(9);
    expect(slots).toEqual(seed.slots);
  });

  it('używa prefiksu modułu i liczby poziomów z typu', () => {
    const slots = slotsFor({ id: 'F-B', type: 'cabinet', prefix: 'B', label: 'SZAFA B', x: 0, z: 0, rotation: 0 });
    expect(slots).toHaveLength(8);
    expect(slots.at(-1)).toEqual({ id: 'B-4-2', fixtureId: 'F-B', label: 'B·4·2', level: 4, slotIndex: 2 });
  });

  it('wieszak ma 6 slotów na jednym poziomie', () => {
    const slots = slotsFor({ id: 'F-H', type: 'hanger', prefix: 'H', label: 'WIESZAK H', x: 1.25, z: -2.85, rotation: 0 });
    expect(slots.map((s) => s.id)).toEqual(['H-1-1', 'H-1-2', 'H-1-3', 'H-1-4', 'H-1-5', 'H-1-6']);
  });
});

describe('stand_box', () => {
  it('Box: podłogowy, 1 × 0,5 × 0,8 m, dwa rzędy po cztery przegródki, rodzaj „stand”, rzędy przesunięte w głąb', () => {
    expect(FIXTURE_TYPES.stand_box).toMatchObject({
      type: 'stand_box', label: 'Box', width: 1, depth: 0.5, height: 0.8, levels: 2, slotsPerLevel: 4, mount: 'stand', wallMounted: false,
    });
    const { levelZ, levelHeights, depth } = FIXTURE_TYPES.stand_box;
    expect(levelZ).toHaveLength(2);
    expect(levelHeights).toHaveLength(2);
    expect(levelZ![0]).toBeGreaterThan(0);
    expect(levelZ![1]).toBeLessThan(0);
    for (const z of levelZ!) expect(Math.abs(z)).toBeLessThan(depth / 2);
    expect(slotsFor({ id: 'F-B', type: 'stand_box', prefix: 'B', label: 'BOX B', x: 3.5, z: 2.75, rotation: 0 })).toHaveLength(8);
  });
});

describe('nextPrefix', () => {
  it('A→B, Z→AA, AZ→BA, ZZ→AAA', () => {
    expect(nextPrefix('A')).toBe('B');
    expect(nextPrefix('Z')).toBe('AA');
    expect(nextPrefix('AZ')).toBe('BA');
    expect(nextPrefix('ZZ')).toBe('AAA');
  });
});

describe('CATEGORIES', () => {
  it('ma 12 rodzajów w ustalonej kolejności z polskimi etykietami', () => {
    expect(CATEGORIES.length).toBe(12);
    expect(CATEGORIES.map((c) => c.value)).toEqual(['camera', 'lens', 'microphone', 'wireless', 'headphones', 'light', 'light_stand', 'tripod', 'battery', 'recorder', 'cable', 'accessory']);
    expect(categoryLabel('wireless')).toBe('Mikroport');
    expect(CATEGORIES.map((c) => c.label)).toEqual(['Kamera', 'Obiektyw', 'Mikrofon', 'Mikroport', 'Słuchawki', 'Lampa', 'Statyw oświetleniowy', 'Statyw', 'Akumulator', 'Rejestrator', 'Kabel', 'Akcesoria']);
    expect(categoryLabel('cable')).toBe('Kabel');
    expect(categoryLabel('battery')).toBe('Akumulator');
    expect(categoryLabel('accessory')).toBe('Akcesoria');
  });

  it('słuchawki są zaraz po mikroporcie, z etykietą „Słuchawki”', () => {
    const values = CATEGORIES.map((c) => c.value as string);
    expect(values.indexOf('headphones')).toBe(values.indexOf('wireless') + 1);
    expect(categoryLabel('headphones')).toBe('Słuchawki');
  });

  it('statyw oświetleniowy jest zaraz po lampie, z etykietą „Statyw oświetleniowy”', () => {
    const values = CATEGORIES.map((c) => c.value as string);
    expect(values.indexOf('light_stand')).toBe(values.indexOf('light') + 1);
    expect(categoryLabel('light_stand' as never)).toBe('Statyw oświetleniowy');
  });
});
