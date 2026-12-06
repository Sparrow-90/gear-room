import { describe, expect, it } from 'vitest';
import { bezierEasing, linearEasing, progress, springEasing } from './easing';
import { EASE_IN_OUT, EASE_OUT, EASE_SPRING } from './tokens';

/** Points (x, y) of the curve sampled densely along its parameter t. */
function samples([x1, y1, x2, y2]: readonly number[], n = 400): [number, number][] {
  const c = (t: number, a: number, b: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
  return Array.from({ length: n + 1 }, (_, i) => [c(i / n, x1, x2), c(i / n, y1, y2)]);
}

describe('bezierEasing', () => {
  for (const [name, b] of [['ease-in-out', EASE_IN_OUT], ['ease-out', EASE_OUT]] as const) {
    it(`${name}: końce dokładne, wartości zgodne z krzywą`, () => {
      const ease = bezierEasing(b);
      expect(ease(0)).toBe(0);
      expect(ease(1)).toBe(1);
      for (const [x, y] of samples(b)) expect(ease(x)).toBeCloseTo(y, 3);
    });

    it(`${name}: niemalejąca, poza [0,1] przycięta`, () => {
      const ease = bezierEasing(b);
      let prev = -Infinity;
      for (let i = 0; i <= 200; i++) {
        const v = ease(i / 200);
        expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
        prev = v;
      }
      expect(ease(-0.5)).toBe(0);
      expect(ease(1.5)).toBe(1);
    });
  }
});

describe('linearEasing / springEasing', () => {
  it('przechodzi przez punkty linear() rozłożone równo', () => {
    const ease = linearEasing('linear(0, 0.5, 0.75, 1)');
    expect(ease(0)).toBe(0);
    expect(ease(1 / 3)).toBeCloseTo(0.5);
    expect(ease(0.5)).toBeCloseTo(0.625);
    expect(ease(1)).toBe(1);
  });

  it('sprężyna: ten sam łańcuch co --ease-spring, końce dokładne, przestrzał ~1.0063', () => {
    const pts = EASE_SPRING.slice(7, -1).split(',').map(Number);
    expect(springEasing(0)).toBe(0);
    expect(springEasing(1)).toBe(1);
    pts.forEach((y, i) => expect(springEasing(i / (pts.length - 1))).toBeCloseTo(y, 6));
    let peak = 0;
    for (let i = 0; i <= 1000; i++) peak = Math.max(peak, springEasing(i / 1000));
    expect(peak).toBeCloseTo(1.0063, 4);
  });

  it('poza [0,1] przycięta', () => {
    expect(springEasing(-1)).toBe(0);
    expect(springEasing(2)).toBe(1);
  });
});

describe('progress', () => {
  it('0 → 1 w czasie trwania, przycięty', () => {
    expect(progress(100, 100, 400)).toBe(0);
    expect(progress(100, 300, 400)).toBe(0.5);
    expect(progress(100, 900, 400)).toBe(1);
    expect(progress(100, 50, 400)).toBe(0);
  });

  it('czas 0 kończy od razu', () => {
    expect(progress(100, 100, 0)).toBe(1);
  });
});
