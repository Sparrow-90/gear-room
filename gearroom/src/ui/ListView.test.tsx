import { createShelfSeed } from '../domain/seed';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { ListView } from './ListView';

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState({ ...useGearStore.getInitialState(), data: createShelfSeed() });
});

describe('ListView', () => {
  it('renders a row per asset', () => {
    render(<ListView />);
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(7);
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

describe('ListView — grupy kategorii', () => {
  it('each category is its own tbody with a labelled header and a count', () => {
    render(<ListView />);
    const bodies = within(screen.getByRole('table')).getAllByRole('rowgroup').filter((g) => g.tagName === 'TBODY');
    expect(bodies).toHaveLength(3);
    const header = within(bodies[0]).getByRole('rowheader');
    expect(header).toHaveAccessibleName('Kamera, sztuk: 1');
    expect(header.querySelector('.list-table__count')).toHaveTextContent('1');
    expect(within(bodies[0]).getAllByRole('row')).toHaveLength(2);
  });

  it('shows the number of items when a category has several', () => {
    act(() => useGearStore.getState().setCurrentUser('u-admin'));
    useGearStore.setState((st) => ({ data: { ...st.data, assets: [...st.data.assets, { ...st.data.assets[0], id: 'GR-0010', assetCode: 'GR-0010', name: 'Sony FX6' }] } }));
    render(<ListView />);
    const header = screen.getByRole('rowheader', { name: /Kamera/ });
    expect(header.querySelector('.list-table__count')).toHaveTextContent('2');
    expect(header).toHaveAccessibleName('Kamera, sztuk: 2');
  });

  it('click and Enter in a row of the second group select the asset', async () => {
    const user = userEvent.setup();
    render(<ListView />);
    await user.click(screen.getByText('Sony FE 24\u201170 GM II'));
    expect(screen.getByRole('row', { name: /Sony FE 24\u201170/ })).toHaveAttribute('aria-current', 'true');
    screen.getByRole('row', { name: /Rode NTG5/ }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('row', { name: /Rode NTG5/ })).toHaveAttribute('aria-current', 'true');
  });

  it('a category with only archived gear is hidden until „Pokaż wycofane”', async () => {
    const user = userEvent.setup();
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().archiveAsset('GR-0003');
    });
    render(<ListView />);
    expect(screen.queryByRole('rowheader', { name: /Mikrofon/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Pokaż wycofane' }));
    expect(screen.getByRole('rowheader', { name: /Mikrofon/ })).toBeInTheDocument();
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
    expect(screen.getByRole('rowheader', { name: /Lampa/ })).toBeInTheDocument();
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
    expect(within(row).getAllByRole('cell')[2]).toHaveTextContent('—');
  });
});

describe('ListView — kolumny', () => {
  it('SPRZĘT, KOD, MIEJSCE, STATUS, TRZYMA; no category column (the group header names it)', () => {
    render(<ListView />);
    const heads = within(screen.getByRole('table')).getAllByRole('columnheader').map((h) => h.textContent);
    expect(heads).toEqual(['SPRZĘT', 'KOD', 'MIEJSCE', 'STATUS', 'TRZYMA']);
    expect(screen.getByRole('rowheader', { name: /Kamera/ })).toHaveAttribute('colspan', '5');
  });

  it('a row starts with a decorative thumbnail of its category before the name', () => {
    render(<ListView />);
    const row = screen.getByRole('row', { name: /Rode NTG5/ });
    const first = within(row).getAllByRole('cell')[0];
    const img = first.querySelector('img.gear-thumb') as HTMLImageElement;
    expect(img).not.toBeNull();
    expect(img).toHaveAttribute('alt', '');
    expect(img.getAttribute('src')).toMatch(/gear\/microphone\.png$/);
    expect(first).toHaveTextContent('Rode NTG5');
    expect(within(row).getAllByRole('cell')[1]).toHaveTextContent('GR-0003');
  });
});

describe('ListView — były członek', () => {
  it('wypożyczenie osoby spoza listy członków pokazuje „Były uczestnik zespołu”', async () => {
    await useGearStore.getState().checkoutAsset('GR-0001');
    act(() => useGearStore.setState((s) => ({ data: { ...s.data, loans: s.data.loans.map((l) => ({ ...l, borrowerId: 'u-gone' })) } })));
    render(<ListView />);
    expect(screen.getByRole('row', { name: /Sony FX3/ })).toHaveTextContent('Były uczestnik zespołu');
  });
});
