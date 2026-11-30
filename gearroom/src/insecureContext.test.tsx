import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGearStore } from './store/useGearStore';
import { AssetCard } from './ui/AssetCard';

// Plain-http LAN access (phones): crypto.randomUUID is undefined outside a secure context.
describe('without crypto.randomUUID (insecure context)', () => {
  beforeEach(() => {
    localStorage.clear();
    useGearStore.setState(useGearStore.getInitialState());
    const real = globalThis.crypto;
    vi.stubGlobal('crypto', { getRandomValues: <T extends ArrayBufferView>(a: T) => real.getRandomValues(a) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders the asset card', () => {
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.getByRole('button', { name: 'Pobierz' })).toBeInTheDocument();
  });

  it('runs a store action', () => {
    expect(useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
  });
});
