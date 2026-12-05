import { describe, expect, it } from 'vitest';
import { createShelfSeed as createSeed } from './seed';
import { searchAssets } from './search';

describe('searchAssets', () => {
  const { assets } = createSeed();

  it('trimuje i ignoruje wielkość liter', () => {
    expect(searchAssets(assets, '  sony ')).toHaveLength(2);
  });

  it('dopasowuje po assetCode', () => {
    expect(searchAssets(assets, '0002').map((a) => a.id)).toEqual(['GR-0002']);
  });

  it('dopasowuje po nazwie', () => {
    expect(searchAssets(assets, 'NTG').map((a) => a.id)).toEqual(['GR-0003']);
  });

  it('dopasowuje po numerze seryjnym', () => {
    const withSerial = assets.map((a) => (a.id === 'GR-0001' ? { ...a, serial: 'SN-XYZ-42' } : a));
    expect(searchAssets(withSerial, 'xyz-42').map((a) => a.id)).toEqual(['GR-0001']);
  });

  it('brak dopasowania → pusta lista', () => {
    expect(searchAssets(assets, 'xyz')).toEqual([]);
  });

  it('pusty query → wszystkie w kolejności wejścia', () => {
    expect(searchAssets(assets, '').map((a) => a.id)).toEqual(['GR-0001', 'GR-0002', 'GR-0003']);
  });

  it('pomija sprzęt wycofany (ARCHIVED)', () => {
    const withArchived = assets.map((a) => (a.id === 'GR-0001' ? { ...a, status: 'ARCHIVED' as const } : a));
    expect(searchAssets(withArchived, 'sony').map((a) => a.id)).toEqual(['GR-0002']);
    expect(searchAssets(withArchived, '').map((a) => a.id)).toEqual(['GR-0002', 'GR-0003']);
  });
});
