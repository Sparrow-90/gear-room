import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { AssetCard } from './AssetCard';

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
});

describe('AssetCard', () => {
  it('shows available asset with checkout action', () => {
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.getByText('Dostępny')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pobierz' })).toBeInTheDocument();
    expect(screen.getAllByText('GR-0001').length).toBeGreaterThan(0);
  });

  it('checks out after confirmation', async () => {
    const user = userEvent.setup();
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Pobierz' }));
    await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    expect(screen.getByText('Pobrany')).toBeInTheDocument();
    expect(screen.getAllByText('Kuba').length).toBeGreaterThan(0);
  });

  it('hides return for a non-borrower member', () => {
    useGearStore.getState().setCurrentUser('u-admin');
    useGearStore.getState().checkoutAsset('GR-0001');
    useGearStore.getState().setCurrentUser('u-member');
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.queryByRole('button', { name: 'Zwróć' })).not.toBeInTheDocument();
  });

  it('restricts resolving a needs-attention asset to admin', () => {
    useGearStore.getState().reportIssue('GR-0001', 'Pęknięty bagnet');
    const { unmount } = render(<AssetCard assetId="GR-0001" />);
    expect(screen.getByText(/Pęknięty bagnet/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pobierz' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Zamknij zgłoszenie' })).not.toBeInTheDocument();
    unmount();
    useGearStore.getState().setCurrentUser('u-admin');
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.getByRole('button', { name: 'Zamknij zgłoszenie' })).toBeInTheDocument();
  });
});
