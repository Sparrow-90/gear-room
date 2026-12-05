import { createShelfSeed } from '../domain/seed';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { ListView } from './ListView';
import { SidePanelContent } from './SidePanel';

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState({ ...useGearStore.getInitialState(), data: createShelfSeed() });
});

describe('SidePanelContent slot view', () => {
  it('opens the card of the asset assigned to a slot', async () => {
    const user = userEvent.setup();
    const asset = useGearStore.getState().data.assets.find((a) => a.id === 'GR-0001')!;
    expect(await useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    useGearStore.getState().select({ kind: 'slot', id: asset.homeSlotId! });
    render(<SidePanelContent />);
    await user.click(screen.getByRole('button', { name: 'Otwórz kartę' }));
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0001' });
    expect(screen.getByRole('region', { name: `Karta ${asset.assetCode}` })).toBeInTheDocument();
  });

  it('has no card button for a slot without an assigned asset', () => {
    const { data } = useGearStore.getState();
    const free = data.slots.find((s) => !data.assets.some((a) => a.homeSlotId === s.id))!;
    useGearStore.getState().select({ kind: 'slot', id: free.id });
    render(<SidePanelContent />);
    expect(screen.getByText('Wolne miejsce')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Otwórz kartę' })).not.toBeInTheDocument();
  });
});

describe('SidePanelContent — dodawanie z pustego miejsca', () => {
  it('admin: „Dodaj sprzęt tutaj” otwiera NOWY SPRZĘT z wybranym miejscem; po dodaniu widać kartę', async () => {
    const user = userEvent.setup();
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().select({ kind: 'slot', id: 'A-3-3' });
    });
    render(<SidePanelContent />);
    await user.click(screen.getByRole('button', { name: 'Dodaj sprzęt tutaj' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText('Miejsce')).toHaveValue('A-3-3');
    await user.type(within(dialog).getByLabelText('Nazwa'), 'Zoom F6');
    await user.selectOptions(within(dialog).getByLabelText('Rodzaj'), 'recorder');
    await user.click(within(dialog).getByRole('button', { name: 'Dodaj sprzęt' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const created = useGearStore.getState().data.assets.at(-1)!;
    expect(created).toMatchObject({ name: 'Zoom F6', homeSlotId: 'A-3-3' });
    expect(screen.getByRole('region', { name: 'Karta GR-0004' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dodano sprzęt.');
  });

  it('członek nie widzi „Dodaj sprzęt tutaj”', () => {
    act(() => useGearStore.getState().select({ kind: 'slot', id: 'A-3-3' }));
    render(<SidePanelContent />);
    expect(screen.queryByRole('button', { name: 'Dodaj sprzęt tutaj' })).not.toBeInTheDocument();
  });

  it('miejsce zajęte (także przez lastSlotId) nie ma „Dodaj sprzęt tutaj”', () => {
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().checkoutAsset('GR-0001');
      useGearStore.getState().returnAsset('GR-0001', { condition: 'OK', slotId: 'A-3-3' });
      useGearStore.getState().select({ kind: 'slot', id: 'A-3-3' });
    });
    render(<SidePanelContent />);
    expect(screen.queryByRole('button', { name: 'Dodaj sprzęt tutaj' })).not.toBeInTheDocument();
  });
});

describe('SidePanelContent — miejsce zajęte przez zwrot', () => {
  it('miejsce zajęte tylko przez lastSlotId innego sprzętu nie jest „Wolne miejsce”', async () => {
    const user = userEvent.setup();
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().checkoutAsset('GR-0001');
      useGearStore.getState().returnAsset('GR-0001', { condition: 'OK', slotId: 'A-3-3' });
      useGearStore.getState().select({ kind: 'slot', id: 'A-3-3' });
    });
    render(<SidePanelContent />);
    expect(screen.queryByText('Wolne miejsce')).not.toBeInTheDocument();
    expect(screen.getByText('Zajęte — Sony FX3 (zwrócony tutaj)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Otwórz kartę' }));
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0001' });
  });
});

describe('SidePanelContent — widok modułu', () => {
  it('slot zajęty tylko przez lastSlotId pokazuje „zwrócony tutaj”, nie „Wolne miejsce”', async () => {
    const user = userEvent.setup();
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().checkoutAsset('GR-0001');
      useGearStore.getState().returnAsset('GR-0001', { condition: 'OK', slotId: 'A-3-3' });
      useGearStore.getState().select({ kind: 'fixture', id: 'F-A' });
    });
    render(<SidePanelContent />);
    const row = screen.getByText('A·3·3').closest('li')!;
    expect(within(row).queryByText('Wolne miejsce')).not.toBeInTheDocument();
    const open = within(row).getByRole('button', { name: 'Zajęte — Sony FX3 (zwrócony tutaj)' });
    await user.click(open);
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0001' });
  });
});

describe('Katalog end-to-end: wycofanie z karty, lista', () => {
  it('wycofanie przez ConfirmDialog usuwa sprzęt z listy; „Pokaż wycofane” pokazuje go z „—”', async () => {
    const user = userEvent.setup();
    act(() => useGearStore.getState().setCurrentUser('u-admin'));
    render(<><ListView /><SidePanelContent /></>);
    await user.click(screen.getByRole('row', { name: /Rode NTG5/ }));
    await user.click(screen.getByRole('button', { name: 'Wycofaj z użytku' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Wycofaj' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /Rode NTG5/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Pokaż wycofane' }));
    const row = screen.getByRole('row', { name: /Rode NTG5/ });
    expect(row).toHaveTextContent('Wycofany');
    expect(within(row).getAllByRole('cell')[3]).toHaveTextContent('—');
  });
});

describe('SidePanelContent — zakładka ZESPÓŁ', () => {
  const PIO = { id: 'u-pio', name: 'Piotrek Nowak', role: 'member' as const, email: 'piotrek@studio-a.test' };
  const online = () => {
    const d = useGearStore.getState().data;
    useGearStore.setState({
      mode: 'online', workspaceId: 'ws-1', view: 'team', currentUserId: 'u-admin',
      data: { ...d, users: [...d.users, PIO] },
      team: {
        invitations: [{ id: 'i1', email: 'ola@x.pl', role: 'member', expiresAt: '2026-12-09T12:00:00.000Z' }],
        link: null,
        status: 'ready',
      },
    });
  };

  it('bez zaznaczenia: podpowiedź zespołu', () => {
    online();
    render(<SidePanelContent />);
    expect(screen.getByText('Wybierz osobę, aby zobaczyć jej sprzęt i historię.')).toBeInTheDocument();
  });

  it('poza zespołem bez zaznaczenia: podpowiedź sprzętu', () => {
    render(<SidePanelContent />);
    expect(screen.getByText('Wybierz sprzęt z listy, wyszukiwarki lub sceny.')).toBeInTheDocument();
  });

  it.each([
    [{ kind: 'member', id: 'u-pio' }, 'Piotrek Nowak'],
    [{ kind: 'invitation', id: 'i1' }, 'ola@x.pl'],
    [{ kind: 'team-invite' }, 'Zaproś osobę'],
    [{ kind: 'team-link' }, 'Link do dołączenia'],
  ] as const)('zaznaczenie %o pokazuje kartę %s', (selection, heading) => {
    online();
    act(() => useGearStore.setState({ selection }));
    render(<SidePanelContent />);
    expect(screen.getByRole('heading', { level: 2, name: heading })).toBeInTheDocument();
    expect(screen.queryByText('Wolne miejsce')).not.toBeInTheDocument();
  });
});
