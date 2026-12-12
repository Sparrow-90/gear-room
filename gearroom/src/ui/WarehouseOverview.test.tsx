import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../auth/useAuthStore';
import { createSeed } from '../domain/seed';
import type { ActivityEvent, Asset, GearState, Loan } from '../domain/types';
import { useGearStore } from '../store/useGearStore';
import { online as teamOnline, MAT, PIO, stubMedia } from './team/testUtils';
import { SidePanelContent } from './SidePanel';
import { WarehouseOverview } from './WarehouseOverview';

const NOW = new Date(2026, 11, 9, 14, 30);
const ago = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString();
const loan = (id: string, assetId: string, borrowerId: string | null, checkedOutAt: string): Loan => ({ id, assetId, borrowerId, checkedOutAt });
const ev = (id: string, action: ActivityEvent['action'], occurredAt: string, actorId: string | null, assetId?: string): ActivityEvent =>
  ({ id, action, occurredAt, actorId, operationId: id, ...(assetId ? { assetId } : {}) });

/** The seed with the given assets checked out (by loans) or flagged. */
function state(loans: Loan[], flagged: string[] = [], extra: Partial<GearState> = {}): GearState {
  const s = { ...createSeed(), ...extra };
  const out = new Set(loans.map((l) => l.assetId));
  const assets: Asset[] = s.assets.map((a) =>
    out.has(a.id) ? { ...a, status: 'CHECKED_OUT' } : flagged.includes(a.id) ? { ...a, status: 'NEEDS_ATTENTION' } : a);
  return { ...s, assets, loans };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  localStorage.clear();
  useGearStore.setState({ ...useGearStore.getInitialState(), data: createSeed() });
  useAuthStore.setState({ membership: null });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const stat = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement!;

describe('WarehouseOverview — liczniki', () => {
  it('dostępne / pobrane / wymaga uwagi bez wycofanych; uwaga bez akcentu, gdy 0', () => {
    const total = createSeed().assets.length;
    useGearStore.setState({ data: state([loan('l1', 'GR-0001', 'u-member', ago(10))]) });
    render(<WarehouseOverview />);
    expect(screen.getByRole('heading', { name: 'Stan magazynu' })).toBeInTheDocument();
    expect(stat('dostępne')).toHaveTextContent(String(total - 1));
    expect(stat('pobrane')).toHaveTextContent('1');
    expect(stat('wymaga uwagi')).toHaveTextContent('0');
    expect(stat('wymaga uwagi')).not.toHaveAttribute('data-warn');
  });

  it('usterka: komórka uwagi wyróżniona; pasek ma trzy części w proporcji', () => {
    useGearStore.setState({ data: state([loan('l1', 'GR-0001', 'u-member', ago(10))], ['GR-0002']) });
    const { container } = render(<WarehouseOverview />);
    expect(stat('wymaga uwagi')).toHaveAttribute('data-warn');
    const parts = [...container.querySelectorAll('.overview__meter i')] as HTMLElement[];
    expect(parts.map((p) => p.style.flexGrow)).toEqual([String(createSeed().assets.length - 2), '1', '1']);
  });

  it('demo: bez nazwy studia i bez kropki „na żywo”', () => {
    const { container } = render(<WarehouseOverview />);
    expect(container.querySelector('.overview__where')).toBeNull();
  });

  it('online: nazwa studia i stan połączenia', () => {
    act(() => {
      teamOnline(MAT.id);
      useGearStore.setState({ view: 'explore', live: 'live' });
    });
    render(<WarehouseOverview />);
    expect(screen.getByText(/Studio A ·/)).toHaveTextContent('Studio A · na żywo');
  });
});

describe('WarehouseOverview — kto ma sprzęt', () => {
  it('nikt nic nie ma: jedno spokojne zdanie', () => {
    render(<WarehouseOverview />);
    expect(screen.getByText('Cały sprzęt jest na miejscu.')).toBeInTheDocument();
  });

  it('osoba, miniatury (do 3, potem +N) i „od …” najstarszego pobrania', () => {
    const seed = createSeed();
    const fifth: Asset = { ...seed.assets[0], id: 'GR-0005', assetCode: 'GR-0005', name: 'XLR 5 m', category: 'cable', homeSlotId: 'A-1-1', lastSlotId: 'A-1-1' };
    const four = seed.assets.map((a, i) => loan(`l${i}`, a.id, 'u-member', ago(60 * 24 * 2 + i)));
    useGearStore.setState({ data: state([...four, loan('l9', 'GR-0005', 'u-admin', ago(12))], [], { assets: [...seed.assets, fifth] }) });
    render(<WarehouseOverview />);
    const rows = within(screen.getByText('Kto ma sprzęt').nextElementSibling as HTMLElement).getAllByRole('button');
    expect(rows[0]).toHaveTextContent('Kuba');
    expect(rows[0]).toHaveTextContent('od 2 dni');
    expect(rows[0]).toHaveTextContent('+1');
    expect(rows[0]).toHaveAccessibleName('Kuba, 4 sztuki, od 2 dni');
    expect(rows[0].querySelectorAll('img.gear-thumb')).toHaveLength(3);
    expect(rows[1]).toHaveTextContent('Ola');
    expect(rows[1]).toHaveTextContent('od 12 min');
  });

  it('demo: klik w osobę otwiera jej najdłużej trzymany sprzęt', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    useGearStore.setState({ data: state([loan('l1', 'GR-0001', 'u-member', ago(5)), loan('l2', 'GR-0003', 'u-member', ago(50))]) });
    render(<WarehouseOverview />);
    await user.click(screen.getByRole('button', { name: /Kuba/ }));
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0003' });
    expect(useGearStore.getState().view).toBe('explore');
  });

  it('online: klik w osobę otwiera ZESPÓŁ i jej kartę', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    act(() => {
      teamOnline(MAT.id, [MAT, PIO], [loan('l1', 'GR-0001', PIO.id, ago(30))]);
      useGearStore.setState({ view: 'explore' });
    });
    render(<WarehouseOverview />);
    await user.click(screen.getByRole('button', { name: /Piotrek Nowak/ }));
    expect(useGearStore.getState().view).toBe('team');
    expect(useGearStore.getState().selection).toEqual({ kind: 'member', id: PIO.id });
  });

  it('online: osoba spoza zespołu → jej sprzęt (nie ma karty osoby)', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    act(() => {
      teamOnline(MAT.id, [MAT], [loan('l1', 'GR-0001', 'u-gone', ago(30))]);
      useGearStore.setState({ view: 'explore' });
    });
    render(<WarehouseOverview />);
    await user.click(screen.getByRole('button', { name: /Były członek zespołu/ }));
    expect(useGearStore.getState().view).toBe('explore');
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0001' });
  });
});

describe('WarehouseOverview — ostatnio', () => {
  it('5 najnowszych zdarzeń jako „osoba · co · sprzęt” z czasem względnym; klik otwiera sprzęt', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const events = [
      ev('e1', 'CHECKOUT', ago(12), 'u-member', 'GR-0003'),
      ev('e2', 'LAYOUT_SAVED', ago(60), 'u-admin'),
      ev('e3', 'RETURN', ago(60 * 24 * 3), 'u-member', 'GR-0001'),
      ...[4, 5, 6].map((d) => ev(`e${d}`, 'ASSET_CREATED', ago(60 * 24 * 7 * d), 'u-admin', 'GR-0002')),
    ];
    useGearStore.setState({ data: { ...createSeed(), events } });
    render(<WarehouseOverview />);
    const list = screen.getByText('Ostatnio').nextElementSibling as HTMLElement;
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(5);
    expect(items[0]).toHaveTextContent('Kuba · pobranie · Rode NTG512 min');
    expect(items[1]).toHaveTextContent('Ola · zapis układu1 godz.');
    expect(within(items[1]).queryByRole('button')).toBeNull();
    expect(items[2]).toHaveTextContent('Kuba · zwrot · Sony FX33 dni');
    expect(items[3]).toHaveTextContent('Ola · dodanie sprzętu · Sony FE 24-70 GM II4 tyg.');
    await user.click(within(items[0]).getByRole('button'));
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0003' });
  });
});

describe('WarehouseOverview — ostatnio: wycofany sprzęt', () => {
  it('wycofanie: klik otwiera kartę wycofanego sprzętu (bez miejsca; kamera zostaje)', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const s = createSeed();
    const assets = s.assets.map((a) => (a.id === 'GR-0003' ? { ...a, status: 'ARCHIVED' as const, homeSlotId: null } : a));
    useGearStore.setState({ data: { ...s, assets, events: [ev('e1', 'ASSET_ARCHIVED', ago(3), 'u-admin', 'GR-0003')] } });
    render(<WarehouseOverview />);
    await user.click(screen.getByRole('button', { name: /Ola · wycofanie z użytku · Rode NTG5/ }));
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0003' });
  });
});

describe('WarehouseOverview — pusty magazyn', () => {
  it('admin: podpowiedź (lista albo wolne miejsce) i przejście do LISTY', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    useGearStore.setState({ currentUserId: 'u-admin', data: { ...createSeed(), assets: [] } });
    render(<WarehouseOverview />);
    expect(screen.getByText('Magazyn jest pusty.')).toBeInTheDocument();
    expect(screen.getByText(/na liście \(„\+ Dodaj sprzęt”\) albo kliknij wolne miejsce/)).toBeInTheDocument();
    expect(screen.queryByText('dostępne')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Przejdź do listy' }));
    expect(useGearStore.getState().view).toBe('list');
    expect(screen.queryByRole('button', { name: 'Przejdź do listy' })).toBeNull();
  });

  it('członek: bez przycisku, informacja o administratorze', () => {
    useGearStore.setState({ currentUserId: 'u-member', data: { ...createSeed(), assets: [] } });
    render(<WarehouseOverview />);
    expect(screen.getByText(/Sprzęt dodaje administrator/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('sam wycofany sprzęt to też pusty magazyn', () => {
    const s = createSeed();
    useGearStore.setState({ data: { ...s, assets: s.assets.map((a) => ({ ...a, status: 'ARCHIVED' as const, homeSlotId: null })) } });
    render(<WarehouseOverview />);
    expect(screen.getByText('Magazyn jest pusty.')).toBeInTheDocument();
  });
});

describe('WarehouseOverview — fokus po otwarciu (wiersz znika razem z panelem)', () => {
  it('Enter na zdarzeniu: fokus na nagłówku karty sprzętu, nie na <body>', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    useGearStore.setState({ data: { ...createSeed(), events: [ev('e1', 'CHECKOUT', ago(12), 'u-member', 'GR-0003')] } });
    render(<SidePanelContent />);
    const row = screen.getByRole('button', { name: /Kuba · pobranie · Rode NTG5/ });
    row.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { level: 2, name: 'Rode NTG5' })).toHaveFocus();
  });

  it('demo: Enter na osobie → fokus na nagłówku karty jej sprzętu', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    useGearStore.setState({ data: state([loan('l1', 'GR-0001', 'u-member', ago(30))]) });
    render(<SidePanelContent />);
    screen.getByRole('button', { name: /Kuba/ }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { level: 2, name: 'Sony FX3' })).toHaveFocus();
  });

  it('online: Enter na osobie → fokus na nagłówku jej karty w ZESPOLE', async () => {
    stubMedia(false);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    act(() => {
      teamOnline(MAT.id, [MAT, PIO], [loan('l1', 'GR-0001', PIO.id, ago(30))]);
      useGearStore.setState({ view: 'explore' });
    });
    render(<SidePanelContent />);
    screen.getByRole('button', { name: /Piotrek Nowak/ }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { level: 2, name: 'Piotrek Nowak' })).toHaveFocus();
  });

  it('nazwa dostępna zdarzenia mówi „… temu”', () => {
    useGearStore.setState({ data: { ...createSeed(), events: [ev('e1', 'CHECKOUT', ago(12), 'u-member', 'GR-0003')] } });
    render(<WarehouseOverview />);
    expect(screen.getByRole('button', { name: 'Kuba · pobranie · Rode NTG5, 12 min temu' })).toBeInTheDocument();
  });
});
