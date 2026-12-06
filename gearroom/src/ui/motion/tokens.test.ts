/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DURATION, EASE_IN_OUT, EASE_OUT, EASE_SPRING, STAGGER, TILE_ROT, cubicBezier, staggerDelays } from './tokens';

/** `--name: value;` pairs of the motion.css `:root` block, comments stripped. */
function parseTokens(source: string): Map<string, string> {
  const out = new Map<string, string>();
  const body = source.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of body.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) out.set(m[1], m[2].trim());
  return out;
}

// Read from disk: Vitest stubs CSS imports (even `?raw`) to empty strings.
const css = readFileSync(join(import.meta.dirname, '../../styles/motion.css'), 'utf8');

const ms = (v: string) => {
  expect(v).toMatch(/^\d+ms$/);
  return Number(v.slice(0, -2));
};

describe('motion tokens — CSS == TS', () => {
  const tokens = parseTokens(css);

  it('ten sam zestaw nazw w CSS i TS', () => {
    const tsNames = ['ease-out', 'ease-in-out', 'ease-spring', 'stagger', ...Object.keys(DURATION).map((k) => `d-${k}`)];
    expect([...tokens.keys()].sort()).toEqual(tsNames.sort());
  });

  it('easingi', () => {
    expect(tokens.get('ease-out')).toBe('cubic-bezier(0.23, 1, 0.32, 1)');
    expect(tokens.get('ease-out')).toBe(cubicBezier(EASE_OUT));
    expect(tokens.get('ease-in-out')).toBe('cubic-bezier(0.77, 0, 0.175, 1)');
    expect(tokens.get('ease-in-out')).toBe(cubicBezier(EASE_IN_OUT));
    expect(tokens.get('ease-spring')).toBe(EASE_SPRING);
  });

  it('czasy (ms) i stagger', () => {
    for (const [k, v] of Object.entries(DURATION)) expect(ms(tokens.get(`d-${k}`)!), k).toBe(v);
    expect(tokens.get('stagger')!.split(/\s+/).map(Number)).toEqual([...STAGGER]);
    expect(DURATION.tile).toBe(360);
  });

  it('opóźnienia kafelków narastają wg --stagger', () => {
    expect(staggerDelays(7)).toEqual([0, 70, 155, 215, 295, 360, 435]);
    expect(TILE_ROT).toEqual([-1.6, 1.3, -0.9, 1.8, -1.3, 1.0, -1.5]);
  });
});
