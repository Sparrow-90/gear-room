import { describe, expect, it } from 'vitest';
import { noBreakHyphen } from './displayName';

describe('noBreakHyphen', () => {
  it('joins digit ranges with U+2011 and leaves other hyphens alone', () => {
    expect(noBreakHyphen('Sony FE 24-70 GM II')).toBe('Sony FE 24‑70 GM II');
    expect(noBreakHyphen('GR-0001')).toBe('GR-0001');
    expect(noBreakHyphen('1-2-3')).toBe('1‑2‑3');
  });
});
