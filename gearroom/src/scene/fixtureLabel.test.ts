import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../domain/categories';
import { FIXTURE_TYPES, slotsFor } from '../domain/fixtureTypes';
import { createSeed } from '../domain/seed';
import type { Asset, Fixture, FixtureType, GearState } from '../domain/types';
import {
  attentionMarkerOffset,
  fixtureDisplayLabel,
  fixtureLabelY,
  highestAttentionMarker,
  LABEL_CLEARANCE_MIN,
  MARKER_HALF_HEIGHT,
} from './fixtureLabel';
import { fixtureBounds } from './layout';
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

  it('niski znacznik nie zmienia położenia etykiety', () => {
    expect(fixtureLabelY('shelf', 0.5)).toBeCloseTo(fixtureLabelY('shelf'));
  });

  it('etykieta każdego typu staje nad znacznikiem uwagi na najwyższym poziomie, dla każdej kategorii', () => {
    for (const type of Object.keys(FIXTURE_TYPES) as FixtureType[]) {
      const { levelHeights, levels, mount } = FIXTURE_TYPES[type];
      for (const { value: category } of CATEGORIES) {
        const marker = levelHeights[levels - 1] + attentionMarkerOffset(category, mount, true);
        const gap = fixtureLabelY(type, marker) - (marker + MARKER_HALF_HEIGHT);
        expect(gap, `${type}/${category}`).toBeGreaterThanOrEqual(LABEL_CLEARANCE_MIN);
      }
    }
  });

  it('odstęp rośnie z głębokością modułu (etykieta na krawędzi bliżej kamery wypada niżej na ekranie)', () => {
    const marker = 2;
    const [, , dShelf] = fixtureBounds('shelf');
    const [, , dPeg] = fixtureBounds('pegboard');
    expect(dShelf).toBeGreaterThan(dPeg);
    expect(fixtureLabelY('shelf', marker)).toBeGreaterThan(fixtureLabelY('pegboard', marker));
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

describe('highestAttentionMarker', () => {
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
    expect(highestAttentionMarker(data, peg)).toBeUndefined();
  });

  it('sprzęt wymagający uwagi na górnym rzędzie tablicy: wysokość jego znacznika', () => {
    const { data, peg } = withPegboard('NEEDS_ATTENTION', 'C-2-1');
    expect(highestAttentionMarker(data, peg)).toBeCloseTo(1.76 + 0.16);
  });

  it('liczy tylko sprzęt z tego modułu', () => {
    const { data } = withPegboard('NEEDS_ATTENTION', 'C-2-1');
    expect(highestAttentionMarker(data, data.fixtures[0])).toBeUndefined();
  });
});
