import { createSeed, createShelfSeed } from '../domain/seed';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DURATION } from './motion/tokens';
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

  it('członek nie widzi „Dodaj sprzęt tutaj”, tylko informację, że sprzęt dodaje admin', () => {
    act(() => useGearStore.getState().select({ kind: 'slot', id: 'A-3-3' }));
    render(<SidePanelContent />);
    expect(screen.queryByRole('button', { name: 'Dodaj sprzęt tutaj' })).not.toBeInTheDocument();
    expect(screen.getByText('Sprzęt na regałach dodaje admin studia.')).toBeInTheDocument();
  });

  it('admin, widok regału: „+ Dodaj” przy każdym wolnym miejscu otwiera NOWY SPRZĘT z tym miejscem', async () => {
    const user = userEvent.setup();
    const { data } = useGearStore.getState();
    const fixtureId = data.slots.find((s) => s.id === 'A-3-3')!.fixtureId;
    const taken = new Set(data.assets.map((a) => a.homeSlotId));
    const freeCount = data.slots.filter((s) => s.fixtureId === fixtureId && !taken.has(s.id)).length;
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().select({ kind: 'fixture', id: fixtureId });
    });
    render(<SidePanelContent />);
    expect(screen.getAllByRole('button', { name: /^Dodaj sprzęt w miejscu / })).toHaveLength(freeCount);
    await user.click(screen.getByRole('button', { name: 'Dodaj sprzęt w miejscu A·3·3' }));
    expect(within(screen.getByRole('dialog')).getByLabelText('Miejsce')).toHaveValue('A-3-3');
  });

  it('członek, widok regału: wolne miejsca bez przycisku', () => {
    const fixtureId = useGearStore.getState().data.slots.find((s) => s.id === 'A-3-3')!.fixtureId;
    act(() => useGearStore.getState().select({ kind: 'fixture', id: fixtureId }));
    render(<SidePanelContent />);
    expect(screen.queryByRole('button', { name: /^Dodaj sprzęt w miejscu / })).not.toBeInTheDocument();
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
    expect(within(row).getAllByRole('cell')[2]).toHaveTextContent('—');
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

  it('bez zaznaczenia: przegląd zespołu', () => {
    online();
    render(<SidePanelContent />);
    expect(screen.getByRole('heading', { name: 'Przegląd zespołu' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Stan magazynu' })).not.toBeInTheDocument();
  });

  it('poza zespołem bez zaznaczenia: stan magazynu', () => {
    render(<SidePanelContent />);
    expect(screen.getByRole('heading', { name: 'Stan magazynu' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Przegląd zespołu' })).not.toBeInTheDocument();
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

describe('SidePanelContent — odsłonięcie treści przy zmianie wyboru', () => {
  const original = Element.prototype.animate;
  let calls: { el: Element; frames: Keyframe[]; opts: KeyframeAnimationOptions; cancel: ReturnType<typeof vi.fn> }[] = [];
  beforeEach(() => {
    calls = [];
    Element.prototype.animate = vi.fn(function animate(this: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) {
      const cancel = vi.fn();
      calls.push({ el: this, frames, opts, cancel });
      return { cancel, finished: new Promise(() => {}) } as unknown as Animation;
    }) as unknown as typeof Element.prototype.animate;
  });
  afterEach(() => { Element.prototype.animate = original; });
  // The full seed has two fixtures (the shelf and a box).
  const fixtures = () => {
    useGearStore.setState({ data: createSeed() });
    return useGearStore.getState().data.fixtures;
  };

  it('nic przy pierwszym renderze; nowy regał: tytuł odkrywa się od lewej, wiersze wjeżdżają po kolei', () => {
    const [a, b] = fixtures();
    useGearStore.getState().select({ kind: 'fixture', id: a.id });
    render(<SidePanelContent />);
    expect(calls).toHaveLength(0);
    act(() => useGearStore.getState().select({ kind: 'fixture', id: b.id }));
    const [title, ...rows] = calls;
    expect(title.el.tagName).toBe('H2');
    expect(title.frames).toEqual([{ clipPath: 'inset(0 100% 0 0)', opacity: 0.4 }, { clipPath: 'inset(0 0% 0 0)', opacity: 1 }]);
    expect(title.opts.duration).toBe(DURATION.panel);
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.every((r) => r.el.tagName === 'LI')).toBe(true);
    expect(rows[0].frames).toEqual([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }]);
    expect(rows.slice(0, 3).map((r) => r.opts.delay)).toEqual([40, 70, 100]);
  });

  it('kolejna zmiana przerywa poprzednie odsłonięcie; zmiana danych przy tym samym wyborze nic nie gra', () => {
    const [a, b] = fixtures();
    useGearStore.getState().select({ kind: 'fixture', id: a.id });
    render(<SidePanelContent />);
    act(() => useGearStore.getState().select({ kind: 'fixture', id: b.id }));
    const first = [...calls];
    act(() => useGearStore.getState().select({ kind: 'fixture', id: a.id }));
    expect(first.every((c) => c.cancel.mock.calls.length === 1)).toBe(true);
    const n = calls.length;
    act(() => useGearStore.setState({ data: { ...useGearStore.getState().data } }));
    expect(calls).toHaveLength(n);
  });

  it('karta sprzętu nie dostaje odsłonięcia (ma własne wejście)', () => {
    const [a] = fixtures();
    useGearStore.getState().select({ kind: 'fixture', id: a.id });
    render(<SidePanelContent />);
    act(() => useGearStore.getState().select({ kind: 'asset', id: 'GR-0001' }));
    // Only the card's own slide-in (mockup §3), 40 ms late as it replaces the shelf; no heading clip, no row stagger.
    expect(calls).toHaveLength(1);
    expect(calls[0].el.classList.contains('asset-card')).toBe(true);
    expect(calls[0].opts.delay).toBe(40);
  });
});
