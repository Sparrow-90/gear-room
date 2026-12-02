import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { ListView } from './ListView';

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
});

describe('ListView', () => {
  it('renders a row per asset', () => {
    render(<ListView />);
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4);
  });

  it('selects an asset on click', async () => {
    const user = userEvent.setup();
    render(<ListView />);
    await user.click(screen.getByText('Rode NTG5'));
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0003' });
  });

  it('selects an asset on Enter for a focused row', async () => {
    const user = userEvent.setup();
    render(<ListView />);
    screen.getByRole('row', { name: /Rode NTG5/ }).focus();
    await user.keyboard('{Enter}');
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0003' });
  });

  it('marks the selected row with aria-current', async () => {
    const user = userEvent.setup();
    render(<ListView />);
    await user.click(screen.getByText('Rode NTG5'));
    expect(screen.getByRole('row', { name: /Rode NTG5/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('row', { name: /Sony FX3/ })).not.toHaveAttribute('aria-current');
  });
});

describe('ListView — katalog', () => {
  it('członek nie widzi „+ DODAJ SPRZĘT”', () => {
    render(<ListView />);
    expect(screen.queryByRole('button', { name: '+ DODAJ SPRZĘT' })).not.toBeInTheDocument();
  });

  it('admin dodaje sprzęt: GR-0004 jest na liście i zaznaczony', async () => {
    const user = userEvent.setup();
    act(() => useGearStore.getState().setCurrentUser('u-admin'));
    render(<ListView />);
    await user.click(screen.getByRole('button', { name: '+ DODAJ SPRZĘT' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('NOWY SPRZĘT');
    await user.type(within(dialog).getByLabelText('Nazwa'), 'Aputure 600d');
    await user.selectOptions(within(dialog).getByLabelText('Rodzaj'), 'light');
    await user.click(within(dialog).getByRole('button', { name: 'Dodaj sprzęt' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const row = screen.getByRole('row', { name: /GR-0004/ });
    expect(row).toHaveTextContent('Aputure 600d');
    expect(row).toHaveTextContent('Lampa');
    expect(row).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Dodano sprzęt.');
  });

  it('wycofany sprzęt znika z listy; „Pokaż wycofane” pokazuje go z „—”', async () => {
    const user = userEvent.setup();
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().archiveAsset('GR-0003');
    });
    render(<ListView />);
    expect(screen.queryByRole('row', { name: /Rode NTG5/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Pokaż wycofane' }));
    const row = screen.getByRole('row', { name: /Rode NTG5/ });
    expect(row).toHaveTextContent('Wycofany');
    expect(within(row).getAllByRole('cell')[3]).toHaveTextContent('—');
  });
});

describe('ListView — były członek', () => {
  it('wypożyczenie osoby spoza listy członków pokazuje „Były członek zespołu”', async () => {
    await useGearStore.getState().checkoutAsset('GR-0001');
    act(() => useGearStore.setState((s) => ({ data: { ...s.data, loans: s.data.loans.map((l) => ({ ...l, borrowerId: 'u-gone' })) } })));
    render(<ListView />);
    expect(screen.getByRole('row', { name: /Sony FX3/ })).toHaveTextContent('Były członek zespołu');
  });
});
