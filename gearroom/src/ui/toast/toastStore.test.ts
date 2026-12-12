import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGearStore } from '../../store/useGearStore';
import './toastSession';
import { dismissToast, holdToasts, MAX_TOASTS, releaseToasts, resetToasts, showToast, TOAST_EXIT_MS, TOAST_MS, toastScope, toastText, useToastStore } from './toastStore';

const list = () => useToastStore.getState().toasts;
const shown = () => list().filter((t) => !t.leaving);

beforeEach(() => {
  vi.useFakeTimers();
  resetToasts();
});
afterEach(() => {
  resetToasts();
  vi.useRealTimers();
});

describe('toastStore', () => {
  it('pokazuje toast, po 4 s zaczyna wychodzić, po wyjściu znika', () => {
    showToast({ text: 'Pobrano ', strong: 'Sony FX3' });
    expect(shown()).toHaveLength(1);
    expect(toastText(list()[0])).toBe('Pobrano Sony FX3');
    vi.advanceTimersByTime(TOAST_MS - 1);
    expect(shown()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(list()).toHaveLength(1);
    expect(list()[0].leaving).toBe(true);
    vi.advanceTimersByTime(TOAST_EXIT_MS);
    expect(list()).toHaveLength(0);
  });

  it('nowy, ten sam toast zastępuje stary (bez stosu), przesuwa go na dół i liczy 4 s od nowa', () => {
    showToast({ text: 'Zapisano notatkę' });
    showToast({ text: 'Pobrano ', strong: 'A' });
    const id = list()[0].id;
    vi.advanceTimersByTime(3000);
    showToast({ text: 'Zapisano notatkę' });
    expect(list().map((t) => toastText(t))).toEqual(['Pobrano A', 'Zapisano notatkę']);
    expect(list()[1].id).toBe(id);
    vi.advanceTimersByTime(TOAST_MS - 1);
    expect(list().find((t) => t.id === id)?.leaving).toBe(false);
  });

  it('ten sam toast wraca z wychodzenia', () => {
    showToast({ text: 'Zapisano notatkę' });
    vi.advanceTimersByTime(TOAST_MS + 50);
    expect(list()[0].leaving).toBe(true);
    showToast({ text: 'Zapisano notatkę' });
    vi.advanceTimersByTime(TOAST_EXIT_MS);
    expect(shown()).toHaveLength(1);
  });

  it('inny ton to inny toast', () => {
    showToast({ text: 'X' });
    showToast({ text: 'X', tone: 'attention' });
    expect(shown()).toHaveLength(2);
  });

  it(`najwyżej ${MAX_TOASTS} widoczne: najstarszy wychodzi`, () => {
    for (const n of ['1', '2', '3', '4']) showToast({ text: n });
    expect(shown().map((t) => t.text)).toEqual(['2', '3', '4']);
    expect(list()[0]).toMatchObject({ text: '1', leaving: true });
    vi.advanceTimersByTime(TOAST_EXIT_MS);
    expect(list().map((t) => t.text)).toEqual(['2', '3', '4']);
  });

  it('dismissToast: wychodzi od razu, potem znika', () => {
    showToast({ text: 'A' });
    dismissToast(list()[0].id);
    expect(list()[0].leaving).toBe(true);
    vi.advanceTimersByTime(TOAST_EXIT_MS);
    expect(list()).toHaveLength(0);
  });

  it('pauza zatrzymuje odliczanie, wznowienie liczy resztę (nie 4 s od nowa)', () => {
    showToast({ text: 'A' });
    vi.advanceTimersByTime(3000);
    holdToasts('hover');
    vi.advanceTimersByTime(10_000);
    expect(shown()).toHaveLength(1);
    releaseToasts('hover');
    vi.advanceTimersByTime(999);
    expect(shown()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(shown()).toHaveLength(0);
  });

  it('powody pauzy się sumują: fokus i ukryta karta trzymają, dopóki oba nie puszczą', () => {
    showToast({ text: 'A' });
    holdToasts('focus');
    holdToasts('hidden');
    releaseToasts('focus');
    vi.advanceTimersByTime(10_000);
    expect(shown()).toHaveLength(1);
    releaseToasts('hidden');
    vi.advanceTimersByTime(TOAST_MS);
    expect(shown()).toHaveLength(0);
  });

  it('toast dodany w pauzie czeka na wznowienie', () => {
    holdToasts('hover');
    showToast({ text: 'A' });
    vi.advanceTimersByTime(10_000);
    expect(shown()).toHaveLength(1);
    releaseToasts('hover');
    vi.advanceTimersByTime(TOAST_MS);
    expect(shown()).toHaveLength(0);
  });

  it('każde pokazanie podbija licznik ogłoszeń (ten sam tekst ogłaszany ponownie)', () => {
    showToast({ text: 'A' });
    const first = useToastStore.getState().announce;
    showToast({ text: 'A' });
    const second = useToastStore.getState().announce;
    expect(first?.text).toBe('A');
    expect(second?.text).toBe('A');
    expect(second!.n).toBeGreaterThan(first!.n);
  });

  it('zmiana sesji (konto, organizacja, użytkownik) czyści toasty', () => {
    useGearStore.setState(useGearStore.getInitialState());
    showToast({ text: 'A' });
    useGearStore.setState({ mode: 'online', workspaceId: 'ws-1', currentUserId: 'u-x' });
    expect(list()).toEqual([]);
    showToast({ text: 'B' });
    useGearStore.setState({ workspaceId: 'ws-2' });
    expect(list()).toEqual([]);
    showToast({ text: 'C' });
    useGearStore.setState({ currentUserId: 'u-y' });
    expect(list()).toEqual([]);
    showToast({ text: 'D' });
    useGearStore.setState({ selection: null, view: 'list' });
    expect(shown()).toHaveLength(1);
  });

  it('toastScope: wynik akcji, który przyszedł po zmianie sesji, nie pokazuje toastu w nowej', () => {
    useGearStore.setState(useGearStore.getInitialState());
    const say = toastScope();
    useGearStore.getState().stopOnline();
    useGearStore.setState({ mode: 'online', workspaceId: 'ws-9', currentUserId: 'u-z' });
    say({ text: 'Zapisano notatkę' });
    expect(list()).toEqual([]);
    expect(useToastStore.getState().announce).toBeNull();
    const now = toastScope();
    now({ text: 'Zapisano notatkę' });
    expect(shown()).toHaveLength(1);
  });
});
