import { describe, expect, it } from 'vitest';
import { DURATION } from '../ui/motion/tokens';
import { nearestQuarter, startTurn, turnAngle, turnDone } from './viewTurn';

const Q = Math.PI / 2;
const D = DURATION.rotate;

describe('startTurn / turnAngle', () => {
  it('obrót z bieżącego kąta do celu w --d-rotate, ease-in-out', () => {
    const t = startTurn(null, 0, Q, 1000);
    expect(t).toEqual({ from: 0, goal: Q, startedAt: 1000, duration: D });
    expect(turnAngle(t, 1000)).toBe(0);
    const mid = turnAngle(t, 1000 + D / 2);
    expect(mid).toBeGreaterThan(Q * 0.3);
    expect(mid).toBeLessThan(Q * 0.7);
    // ease-in-out: wolny start
    expect(turnAngle(t, 1000 + D * 0.1)).toBeLessThan(Q * 0.05);
    expect(turnAngle(t, 1000 + D)).toBe(Q);
    expect(turnAngle(t, 1000 + D * 3)).toBe(Q);
  });

  it('kolejny klik w trakcie: cel przesuwa się o krok od poprzedniego celu, start z bieżącego kąta', () => {
    const t1 = startTurn(null, 0, Q, 0);
    const mid = turnAngle(t1, D / 2);
    const t2 = startTurn(t1, mid, Q, D / 2);
    expect(t2.from).toBe(mid);
    expect(t2.goal).toBeCloseTo(2 * Q);
    expect(t2.startedAt).toBe(D / 2);
    expect(turnAngle(t2, D / 2)).toBe(mid);
    expect(turnAngle(t2, D / 2 + D)).toBe(2 * Q);
  });

  it('klik w przeciwną stronę w trakcie wraca płynnie', () => {
    const t1 = startTurn(null, 0, Q, 0);
    const mid = turnAngle(t1, D / 3);
    const t2 = startTurn(t1, mid, -Q, D / 3);
    expect(t2.goal).toBeCloseTo(0);
    expect(turnAngle(t2, D / 3 + D)).toBeCloseTo(0);
  });

  it('po zakończonym obrocie (null) cel liczony od bieżącego kąta', () => {
    expect(startTurn(null, Q, -Q, 0).goal).toBe(0);
  });

  it('czas 0 (bez animacji): od razu u celu', () => {
    const t = startTurn(null, 0, Q, 0, 0);
    expect(turnAngle(t, 0)).toBe(Q);
    expect(turnDone(t, 0)).toBe(true);
  });
});

describe('turnDone', () => {
  it('trwa do upływu czasu', () => {
    const t = startTurn(null, 0, Q, 0);
    expect(turnDone(t, 0)).toBe(false);
    expect(turnDone(t, D - 1)).toBe(false);
    expect(turnDone(t, D)).toBe(true);
  });
});

describe('nearestQuarter', () => {
  it('ćwiartka najbliższa kątowi (ściany przełączają się w połowie obrotu)', () => {
    expect(nearestQuarter(0)).toBe(0);
    expect(nearestQuarter(Q * 0.49)).toBe(0);
    expect(nearestQuarter(Q * 0.51)).toBe(1);
    expect(nearestQuarter(2 * Q)).toBe(2);
    expect(nearestQuarter(-Q)).toBe(3);
    expect(nearestQuarter(-Q * 0.6)).toBe(3);
    expect(nearestQuarter(5 * Q)).toBe(1);
  });
});
