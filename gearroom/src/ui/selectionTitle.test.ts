import { describe, expect, it } from 'vitest';
import { createSeed } from '../domain/seed';
import { selectionSubtitle, selectionTitle } from './selectionTitle';

describe('selectionTitle / selectionSubtitle', () => {
  const data = createSeed();
  it('asset: name with a non-breaking digit range; subtitle = category · code', () => {
    expect(selectionTitle(data, { kind: 'asset', id: 'GR-0002' })).toBe('Sony FE 24‑70 GM II');
    expect(selectionSubtitle(data, { kind: 'asset', id: 'GR-0001' })).toMatch(/^Kamera · (SN .+ · )?GR-0001$/);
  });
  it('no subtitle for other selections or none', () => {
    expect(selectionSubtitle(data, null)).toBeUndefined();
    expect(selectionSubtitle(data, { kind: 'slot', id: 'A-1-1' })).toBeUndefined();
  });
});
