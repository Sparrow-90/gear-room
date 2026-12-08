import { describe, expect, it } from 'vitest';
import { wallSearchOrder } from '../domain/viewQuarter';
import { isNearWall, labelFlipped, nextQuarter, quarterTurnAngle, turnAboutCentre, visibleWalls, type Quarter } from './viewQuarter';

const opposite = { back: 'front', front: 'back', left: 'right', right: 'left' } as const;

describe('visibleWalls', () => {
  it('ćwiartka domyślna: tylna i lewa', () => {
    expect(visibleWalls(0)).toEqual(['back', 'left']);
  });

  it('obrót ⟳ prowadzi kolejno: lewa+przednia, przednia+prawa, prawa+tylna', () => {
    expect(visibleWalls(1)).toEqual(['left', 'front']);
    expect(visibleWalls(2)).toEqual(['front', 'right']);
    expect(visibleWalls(3)).toEqual(['right', 'back']);
  });

  it('zawsze dwie sąsiednie (nie naprzeciwległe) ściany', () => {
    for (const q of [0, 1, 2, 3] as Quarter[]) {
      const [a, b] = visibleWalls(q);
      expect(a).not.toBe(b);
      expect(opposite[a]).not.toBe(b);
    }
  });

  it('4 obroty ⟳ (albo ⟲) wracają do ćwiartki 0', () => {
    let q: Quarter = 0;
    for (let i = 0; i < 4; i++) q = nextQuarter(q, 1);
    expect(q).toBe(0);
    for (let i = 0; i < 4; i++) q = nextQuarter(q, -1);
    expect(q).toBe(0);
    expect(nextQuarter(0, -1)).toBe(3);
    expect(nextQuarter(3, 1)).toBe(0);
  });
});

describe('labelFlipped', () => {
  it('ćwiartka 0: mebel frontem do kamery (0°, 90°) czytelny, odwrócony (180°, 270°) — napis obrócony', () => {
    expect(labelFlipped(0, 0)).toBe(false);
    expect(labelFlipped(90, 0)).toBe(false);
    expect(labelFlipped(180, 0)).toBe(true);
    expect(labelFlipped(270, 0)).toBe(true);
  });

  it('ćwiartka 2 (kamera z drugiej strony): odwrotnie', () => {
    expect(labelFlipped(0, 2)).toBe(true);
    expect(labelFlipped(90, 2)).toBe(true);
    expect(labelFlipped(180, 2)).toBe(false);
    expect(labelFlipped(270, 2)).toBe(false);
  });

  it('mebel przy widocznej ścianie (frontem do pokoju) nigdy nie ma obróconego napisu', () => {
    // A fixture against a wall faces away from it: back wall → 0°, left → 90°, front → 180°, right → 270°.
    const facing = { back: 0, left: 90, front: 180, right: 270 } as const;
    for (const q of [0, 1, 2, 3] as Quarter[]) {
      for (const wall of visibleWalls(q)) expect(labelFlipped(facing[wall], q)).toBe(false);
    }
  });
});

describe('turnAboutCentre', () => {
  it('obraca punkt wokół środka pokoju tak jak kamerę (azymut + q·90°)', () => {
    const near = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]));
    near(turnAboutCentre([4, 9, 6], 0), [4, 9, 6]);
    near(turnAboutCentre([4, 9, 6], 1), [6, 9, -4]);
    near(turnAboutCentre([4, 9, 6], 2), [-4, 9, -6]);
    near(turnAboutCentre([4, 9, 6], 3), [-6, 9, 4]);
  });
});

describe('quarterTurnAngle', () => {
  it('kierunek i najkrótsza droga obrotu kamery między ćwiartkami', () => {
    expect(quarterTurnAngle(0, 1)).toBeCloseTo(Math.PI / 2);
    expect(quarterTurnAngle(1, 0)).toBeCloseTo(-Math.PI / 2);
    expect(quarterTurnAngle(0, 3)).toBeCloseTo(-Math.PI / 2);
    expect(quarterTurnAngle(3, 0)).toBeCloseTo(Math.PI / 2);
    expect(Math.abs(quarterTurnAngle(0, 2))).toBeCloseTo(Math.PI);
    expect(quarterTurnAngle(2, 2)).toBe(0);
  });
});

describe('isNearWall', () => {
  // rotation → ściana: 0 tylna, 90 lewa, 180 przednia, 270 prawa
  const nearByQuarter: Record<Quarter, number[]> = {
    0: [180, 270],
    1: [270, 0],
    2: [0, 90],
    3: [90, 180],
  };
  for (const q of [0, 1, 2, 3] as Quarter[]) {
    for (const rotation of [0, 90, 180, 270]) {
      const near = nearByQuarter[q].includes(rotation);
      it(`ćwiartka ${q}, obrót ${rotation}: ${near ? 'bliska' : 'widoczna'} ściana`, () => {
        expect(isNearWall(rotation, q)).toBe(near);
      });
    }
  }

  it('zgadza się z visibleWalls', () => {
    const wallOf: Record<number, string> = { 0: 'back', 90: 'left', 180: 'front', 270: 'right' };
    for (const q of [0, 1, 2, 3] as Quarter[]) {
      for (const r of [0, 90, 180, 270]) expect(isNearWall(r, q)).toBe(!visibleWalls(q).includes(wallOf[r] as never));
    }
  });
});

describe('wallSearchOrder parity with visibleWalls', () => {
  it('the first two walls of the domain search order are exactly the visible pair, in each quarter', () => {
    const byRotation = { 0: 'back', 90: 'left', 180: 'front', 270: 'right' } as const;
    for (const q of [0, 1, 2, 3] as const) {
      expect(wallSearchOrder(q).slice(0, 2).map((r) => byRotation[r])).toEqual(visibleWalls(q));
    }
  });
});
