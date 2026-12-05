import { describe, expect, it } from 'vitest';
import { CATEGORIES, categoryLabel } from './categories';
import { FIXTURE_TYPES, footprint, nextPrefix, slotsFor, snapToGrid } from './fixtureTypes';
import { createSeed } from './seed';

describe('FIXTURE_TYPES', () => {
  it('opisuje cztery typy modułów z wymiarami i poziomami', () => {
    expect(FIXTURE_TYPES.shelf).toMatchObject({ width: 2, depth: 0.5, height: 2.1, levels: 3, slotsPerLevel: 3, levelHeights: [0.35, 1.0, 1.65] });
    expect(FIXTURE_TYPES.cabinet).toMatchObject({ width: 1, depth: 0.5, height: 2.0, levels: 4, slotsPerLevel: 2 });
    expect(FIXTURE_TYPES.table).toMatchObject({ width: 1.5, depth: 1, height: 0.75, levels: 1, slotsPerLevel: 3, levelHeights: [0.75] });
    expect(FIXTURE_TYPES.case).toMatchObject({ width: 1, depth: 0.5, height: 0.35, levels: 1, slotsPerLevel: 2, levelHeights: [0.35] });
    for (const spec of Object.values(FIXTURE_TYPES)) expect(spec.levelHeights).toHaveLength(spec.levels);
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
  it('ma 10 rodzajów w ustalonej kolejności z polskimi etykietami', () => {
    expect(CATEGORIES.length).toBe(10);
    expect(CATEGORIES.map((c) => c.value)).toEqual(['camera', 'lens', 'microphone', 'wireless', 'headphones', 'light', 'tripod', 'battery', 'recorder', 'accessory']);
    expect(categoryLabel('wireless')).toBe('Mikroport');
    expect(CATEGORIES.map((c) => c.label)).toEqual(['Kamera', 'Obiektyw', 'Mikrofon', 'Mikroport', 'Słuchawki', 'Lampa', 'Statyw', 'Akumulator', 'Rejestrator', 'Akcesoria']);
    expect(categoryLabel('battery')).toBe('Akumulator');
    expect(categoryLabel('accessory')).toBe('Akcesoria');
  });

  it('słuchawki są zaraz po mikroporcie, z etykietą „Słuchawki”', () => {
    const values = CATEGORIES.map((c) => c.value as string);
    expect(values.indexOf('headphones')).toBe(values.indexOf('wireless') + 1);
    expect(categoryLabel('headphones')).toBe('Słuchawki');
  });
});
