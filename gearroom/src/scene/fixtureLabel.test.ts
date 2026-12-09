import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../domain/categories';
import { FIXTURE_TYPES, slotsFor } from '../domain/fixtureTypes';
import { createSeed } from '../domain/seed';
import type { Asset, Fixture, FixtureType, GearState } from '../domain/types';
import {
  attentionMarkerOffset,
  fixtureDisplayLabel,
  fixtureLabelY,
  attentionMarkers,
  attentionTagSide,
  labelBand,
  MARKER_REACH,
} from './fixtureLabel';
import { LABEL_CHARACTERS } from './labelCharacters';

describe('fixtureDisplayLabel', () => {
  it('pokazuje etykietę wersalikami, z polskimi literami', () => {
    expect(fixtureDisplayLabel('Walizka C')).toBe('WALIZKA C');
    expect(fixtureDisplayLabel('Stół d')).toBe('STÓŁ D');
    expect(fixtureDisplayLabel('źdźbło ąęćńśż')).toBe('ŹDŹBŁO ĄĘĆŃŚŻ');
    expect(fixtureDisplayLabel('REGAŁ A')).toBe('REGAŁ A');
  });

  it('wersaliki domyślnych nazw modułów mają gotowe glify', () => {
    for (const { label } of Object.values(FIXTURE_TYPES)) {
      for (const ch of fixtureDisplayLabel(`${label} AB`)) expect(LABEL_CHARACTERS).toContain(ch);
    }
    for (const ch of fixtureDisplayLabel('ąćęłńóśźż')) expect(LABEL_CHARACTERS).toContain(ch);
  });
});

describe('fixtureLabelY', () => {
  it('bez znacznika uwagi: nad wysokością modułu, z dodatkowym uniesieniem modułów ściennych', () => {
    expect(fixtureLabelY('shelf')).toBeCloseTo(2.1 + 0.06);
    expect(fixtureLabelY('pegboard')).toBeCloseTo(1.85 + 0.06 + 0.16);
    expect(fixtureLabelY('hanger')).toBeCloseTo(2.0 + 0.06 + 0.12);
  });

  it('znacznik z dala od etykiety (pod nią albo wysoko nad nią) nie przesuwa etykiety', () => {
    expect(fixtureLabelY('shelf', [0.5])).toBeCloseTo(fixtureLabelY('shelf'));
    const lamp = FIXTURE_TYPES.table.levelHeights[0] + attentionMarkerOffset('light', 'shelf', true);
    expect(fixtureLabelY('table', [lamp])).toBeCloseTo(fixtureLabelY('table'));
  });

  it('znacznik na górnym rzędzie tablicy i wieszaka unosi etykietę', () => {
    const peg = FIXTURE_TYPES.pegboard.levelHeights[1] + attentionMarkerOffset('headphones', 'peg', true);
    expect(fixtureLabelY('pegboard', [peg])).toBeGreaterThan(fixtureLabelY('pegboard'));
    const hook = FIXTURE_TYPES.hanger.levelHeights[0] + attentionMarkerOffset('light_stand', 'hook', true);
    expect(fixtureLabelY('hanger', [hook])).toBeGreaterThan(fixtureLabelY('hanger'));
  });

  it('kilka znaczników: etykieta omija każdy, a nie tylko najwyższy', () => {
    const lamp = FIXTURE_TYPES.table.levelHeights[0] + attentionMarkerOffset('light', 'shelf', true);
    const low = fixtureLabelY('table') - 0.05;
    const [lo, hi] = labelBand('table', fixtureLabelY('table', [lamp, low]));
    for (const m of [lamp, low]) expect(m + MARKER_REACH <= lo || m - MARKER_REACH >= hi).toBe(true);
  });

  it('dla każdego typu i kategorii znacznik z plakietką nie zachodzi na etykietę', () => {
    for (const type of Object.keys(FIXTURE_TYPES) as FixtureType[]) {
      const { levelHeights, levels, mount } = FIXTURE_TYPES[type];
      for (let level = 1; level <= levels; level++) {
        for (const { value: category } of CATEGORIES) {
          const marker = levelHeights[level - 1] + attentionMarkerOffset(category, mount, level === levels);
          const [lo, hi] = labelBand(type, fixtureLabelY(type, [marker]));
          const clear = marker + MARKER_REACH <= lo || marker - MARKER_REACH >= hi;
          expect(clear, `${type}/${level}/${category}`).toBe(true);
        }
      }
    }
  });
});

describe('attentionMarkerOffset', () => {
  it('nad stojącym sprzętem: nad jego wierzchem', () => {
    expect(attentionMarkerOffset('camera', 'shelf', false)).toBeCloseTo(0.22 + 0.16);
  });

  it('wiszący sprzęt: nad punktem zawieszenia na górnym rzędzie, pod sprzętem niżej', () => {
    expect(attentionMarkerOffset('headphones', 'peg', true)).toBeCloseTo(0.16);
    expect(attentionMarkerOffset('headphones', 'peg', false)).toBeLessThan(0);
  });
});

describe('attentionMarkers', () => {
  const withPegboard = (status: Asset['status'], slotId: string): { data: GearState; peg: Fixture } => {
    const seed = createSeed();
    const peg: Fixture = { id: 'F-C', type: 'pegboard', prefix: 'C', label: 'Tablica C', x: -3, z: -2.9, rotation: 0 };
    const asset: Asset = { id: 'GR-0100', assetCode: 'GR-0100', name: 'Sony MDR', category: 'headphones', homeSlotId: slotId, lastSlotId: slotId, status, version: 1 };
    return {
      data: { ...seed, fixtures: [...seed.fixtures, peg], slots: [...seed.slots, ...slotsFor(peg)], assets: [...seed.assets, asset] },
      peg,
    };
  };

  it('brak sprzętu wymagającego uwagi: brak znacznika', () => {
    const { data, peg } = withPegboard('AVAILABLE', 'C-2-1');
    expect(attentionMarkers(data, peg)).toEqual([]);
  });

  it('sprzęt wymagający uwagi na górnym rzędzie tablicy: wysokość jego znacznika', () => {
    const { data, peg } = withPegboard('NEEDS_ATTENTION', 'C-2-1');
    const [y, ...rest] = attentionMarkers(data, peg);
    expect(y).toBeCloseTo(1.76 + 0.16);
    expect(rest).toEqual([]);
  });

  it('liczy tylko sprzęt z tego modułu', () => {
    const { data } = withPegboard('NEEDS_ATTENTION', 'C-2-1');
    expect(attentionMarkers(data, data.fixtures[0])).toEqual([]);
  });
});

describe('attentionTagSide', () => {
  it('plakietka staje po stronie, w którą etykieta wznosi się na ekranie', () => {
    // Domyślny widok: moduł na tylnej ścianie (0°) ma etykietę opadającą w prawo, więc plakietka idzie w lewo.
    expect(attentionTagSide(0, 0)).toBe('left');
    // Moduł na lewej ścianie (90°) w tym samym widoku: etykieta wznosi się w prawo.
    expect(attentionTagSide(90, 0)).toBe('right');
  });

  it('po obrocie widoku strona się zmienia razem z nachyleniem etykiety', () => {
    expect(attentionTagSide(0, 1)).toBe('right');
    expect(attentionTagSide(90, 1)).toBe('left');
  });

  it('etykieta odwrócona (moduł tyłem do kamery) też', () => {
    // Tylna ściana w ćwiartce 2: etykieta czytana z tyłu, opada w prawo jak w ćwiartce 0.
    expect(attentionTagSide(0, 2)).toBe('left');
    expect(attentionTagSide(180, 0)).toBe('left');
  });
});
