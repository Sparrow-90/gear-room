import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { errorMessage, useGearStore } from '../store/useGearStore';
import { AssetCard } from './AssetCard';
import { formatTime } from './formatTime';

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
    expect(useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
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

  it('drops flow state when assetId changes', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Pobierz' }));
    expect(screen.getByRole('button', { name: 'Potwierdź pobranie' })).toBeInTheDocument();
    rerender(<AssetCard assetId="GR-0002" />);
    expect(screen.queryByRole('button', { name: 'Potwierdź pobranie' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pobierz' })).toBeInTheDocument();
  });

  it('returns with a note and flags the asset; admin slot defaults to home', async () => {
    const user = userEvent.setup();
    expect(useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    const { unmount } = render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Zwróć' }));
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('Wymaga uwagi'));
    await user.type(screen.getByLabelText('Opis'), 'Zarysowany obiektyw');
    await user.click(screen.getByRole('button', { name: 'Potwierdź zwrot' }));
    expect(screen.getByText('Wymaga uwagi')).toBeInTheDocument();
    expect(screen.getByText(/Zarysowany obiektyw/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Zwrot zapisany.');
    unmount();

    useGearStore.setState(useGearStore.getInitialState());
    useGearStore.getState().setCurrentUser('u-admin');
    expect(useGearStore.getState().checkoutAsset('GR-0002')).toBe(true);
    render(<AssetCard assetId="GR-0002" />);
    await user.click(screen.getByRole('button', { name: 'Zwróć' }));
    const select = screen.getByRole('combobox', { name: 'Slot' }) as HTMLSelectElement;
    expect(select.value).toBe('A-2-2');
    expect(select.options.length).toBe(9);
  });

  it('reports an issue and hides the report action', async () => {
    const user = userEvent.setup();
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Zgłoś usterkę' }));
    await user.type(screen.getByLabelText('Opis usterki'), 'Brak matrycy');
    await user.click(screen.getByRole('button', { name: 'Wyślij zgłoszenie' }));
    expect(screen.getByText('Wymaga uwagi')).toBeInTheDocument();
    expect(screen.getByText(/Brak matrycy/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Zgłoś usterkę' })).not.toBeInTheDocument();
  });

  it('shows a rule error in an alert and no success text', async () => {
    const user = userEvent.setup();
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Pobierz' }));
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().checkoutAsset('GR-0001');
      useGearStore.getState().setCurrentUser('u-member');
    });
    await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    expect(screen.getByRole('alert')).toHaveTextContent(errorMessage.NOT_AVAILABLE);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
  it('disables sending an issue report while the description is blank', async () => {
    const user = userEvent.setup();
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Zgłoś usterkę' }));
    const send = screen.getByRole('button', { name: 'Wyślij zgłoszenie' });
    expect(send).toBeDisabled();
    await user.type(screen.getByLabelText('Opis usterki'), '   ');
    expect(send).toBeDisabled();
    await user.type(screen.getByLabelText('Opis usterki'), 'Luz');
    expect(send).toBeEnabled();
  });
  it('shows an issue reported during a loan', () => {
    expect(useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    expect(useGearStore.getState().reportIssue('GR-0001', 'Rysa na obudowie')).toBe(true);
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.getByText('Pobrany')).toBeInTheDocument();
    expect(screen.getByText('Zgłoszona usterka')).toBeInTheDocument();
    expect(screen.getByText(/Rysa na obudowie/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Zamknij zgłoszenie' })).not.toBeInTheDocument();
  });
  it('shows loan and event times in local time, like the activity log', () => {
    expect(useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    const at = useGearStore.getState().data.loans.at(-1)!.checkedOutAt;
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.getAllByText(formatTime(at)).length).toBe(2); // SINCE + recent events
  });
  it('moves focus into each flow and to the status message after success', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Pobierz' }));
    expect(screen.getByRole('button', { name: 'Potwierdź pobranie' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent('Pobranie zapisane.');
    expect(screen.getByRole('status')).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Zwróć' }));
    expect(screen.getByLabelText('Bez uwag')).toHaveFocus();
    unmount();

    render(<AssetCard assetId="GR-0002" />);
    await user.click(screen.getByRole('button', { name: 'Zgłoś usterkę' }));
    expect(screen.getByLabelText('Opis usterki')).toHaveFocus();
  });
});
