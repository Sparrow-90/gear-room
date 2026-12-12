import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Loan } from '../domain/types';
import { useGearStore } from '../store/useGearStore';
import { SidePanelContent } from './SidePanel';
import { INV, MAT, NOW, ORG, online, PIO, PIO_LOAN, stubMedia } from './team/testUtils';
import { TeamOverview } from './TeamOverview';

const stat = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement!;
const loan = (id: string, assetId: string, borrowerId: string, checkedOutAt: string): Loan => ({ id, assetId, borrowerId, checkedOutAt });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
  stubMedia(false);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('TeamOverview', () => {
  it('admin: nagłówek z nazwą studia, liczniki z zaproszeniami, lista zaproszeń z datą ważności, podpowiedź', () => {
    online(MAT.id);
    useGearStore.setState({ team: { invitations: [INV], link: null, status: 'ready' } });
    render(<TeamOverview />);
    expect(screen.getByRole('heading', { level: 2, name: 'Przegląd zespołu' })).toBeInTheDocument();
    expect(screen.getByText(ORG)).toBeInTheDocument();
    expect(stat('osoby')).toHaveTextContent('2');
    expect(stat('ma sprzęt')).toHaveTextContent('1');
    expect(stat('zaproszenie czeka')).toHaveTextContent('1');
    const invites = screen.getByRole('heading', { name: 'Zaproszenia' }).parentElement!;
    expect(within(invites).getByRole('button', { name: /ola@x\.pl/ })).toHaveTextContent('ważne do 09.12');
    expect(screen.getByText('Kliknij osobę na liście, żeby zobaczyć jej sprzęt i historię.')).toBeInTheDocument();
  });

  it('admin: najwyżej 3 zaproszenia i „+N”; klik otwiera kartę zaproszenia', async () => {
    online(MAT.id);
    const invs = ['a', 'b', 'c', 'd', 'e'].map((x, i) => ({ ...INV, id: x, email: `${x}@x.pl`, expiresAt: `2026-12-1${i}T12:00:00.000Z` }));
    useGearStore.setState({ team: { invitations: invs, link: null, status: 'ready' } });
    const user = userEvent.setup();
    render(<TeamOverview />);
    expect(stat('zaproszeń czeka')).toHaveTextContent('5');
    const invites = screen.getByRole('heading', { name: 'Zaproszenia' }).parentElement!;
    expect(within(invites).getAllByRole('button')).toHaveLength(3);
    expect(invites).toHaveTextContent('+2');
    await user.click(within(invites).getByRole('button', { name: /a@x\.pl/ }));
    expect(useGearStore.getState().selection).toEqual({ kind: 'invitation', id: 'a' });
  });

  it('admin bez zaproszeń: spokojny tekst', () => {
    online(MAT.id);
    render(<TeamOverview />);
    expect(stat('zaproszeń czeka')).toHaveTextContent('0');
    expect(screen.getByText('Nikt nie czeka na dołączenie.')).toBeInTheDocument();
  });

  it.each(['loading', 'error', 'idle'] as const)('admin, zaproszenia nie wczytane (%s): licznik „—”, bez „Nikt nie czeka…”', (status) => {
    online(MAT.id);
    useGearStore.setState({ team: { invitations: [], link: null, status } });
    render(<TeamOverview />);
    expect(stat('zaproszenia czekają')).toHaveTextContent('—');
    expect(screen.queryByText('Nikt nie czeka na dołączenie.')).not.toBeInTheDocument();
  });

  it('uczestnik: bez zaproszeń; trzeci licznik to sztuki poza magazynem', () => {
    online(PIO.id);
    useGearStore.setState({ team: { invitations: [INV], link: null, status: 'ready' } });
    render(<TeamOverview />);
    expect(screen.queryByRole('heading', { name: 'Zaproszenia' })).not.toBeInTheDocument();
    expect(screen.queryByText(/zaprosz/)).not.toBeInTheDocument();
    expect(stat('sztuka poza magazynem')).toHaveTextContent('1');
  });

  it('najdłużej poza magazynem: 3 najstarsze, nazwa pogrubiona · osoba, „od N dni”', () => {
    online(MAT.id, [MAT, PIO], [
      PIO_LOAN,
      loan('l2', 'GR-0002', MAT.id, '2026-12-02T12:00:00.000Z'),
      loan('l3', 'GR-0003', PIO.id, '2026-11-30T12:00:00.000Z'),
      loan('l4', 'GR-0004', MAT.id, '2026-12-03T11:00:00.000Z'),
    ]);
    render(<TeamOverview />);
    const block = screen.getByRole('heading', { name: 'Najdłużej poza magazynem' }).parentElement!;
    const rows = within(block).getAllByRole('button');
    expect(rows).toHaveLength(3);
    const assets = useGearStore.getState().data.assets;
    const name = (id: string) => assets.find((a) => a.id === id)!.name;
    expect(rows[0]).toHaveTextContent(`${name('GR-0003')} · ${PIO.name}od 3 dni`);
    expect(rows[0].querySelector('b')).toHaveTextContent(name('GR-0003'));
    expect(rows[1]).toHaveTextContent(`${name('GR-0001')} · ${PIO.name}`);
    expect(rows[2]).toHaveTextContent(`${name('GR-0002')} · ${MAT.name}od wczoraj`);
    expect(stat('mają sprzęt')).toHaveTextContent('2');
  });

  it('nic poza magazynem: „Cały sprzęt jest na miejscu.”', () => {
    online(MAT.id, [MAT, PIO], []);
    render(<TeamOverview />);
    expect(screen.getByText('Cały sprzęt jest na miejscu.')).toBeInTheDocument();
  });

  it('klik w wiersz otwiera kartę sprzętu w panelu z fokusem na jej nagłówku', async () => {
    online(MAT.id);
    const user = userEvent.setup();
    render(<SidePanelContent />);
    const name = useGearStore.getState().data.assets.find((a) => a.id === 'GR-0001')!.name;
    await user.click(screen.getByRole('button', { name: new RegExp(`^${name}, ${PIO.name}`) }));
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0001' });
    expect(useGearStore.getState().view).toBe('team');
    expect(screen.getByRole('heading', { level: 2, name })).toHaveFocus();
  });
});
