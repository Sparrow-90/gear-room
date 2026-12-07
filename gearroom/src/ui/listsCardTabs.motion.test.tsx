import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createShelfSeed } from '../domain/seed';
import type { ActivityEvent } from '../domain/types';
import { useGearStore } from '../store/useGearStore';
import { spyAnimate, stubReducedMotion, type AnimCall } from '../test/animateSpy';
import { ActivityLog } from './ActivityLog';
import { AppShell } from './AppShell';
import { AssetCard } from './AssetCard';
import { ListView } from './ListView';
import { resetInputModality } from './motion/inputModality';
import { DURATION, EASE_IN_OUT, cubicBezier } from './motion/tokens';
import { SidePanelContent } from './SidePanel';
import { TopBar } from './TopBar';

let spy: ReturnType<typeof spyAnimate>;
beforeEach(() => {
  localStorage.clear();
  useGearStore.setState({ ...useGearStore.getInitialState(), data: createShelfSeed() });
  resetInputModality();
  stubReducedMotion(false);
  spy = spyAnimate();
});
afterEach(() => {
  spy.restore();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const on = (pred: (el: Element) => boolean) => spy.calls.filter((c) => pred(c.el));
const flashes = () => spy.calls.filter((c) => c.opts.pseudoElement === '::before');

// ── Aktywność ────────────────────────────────────────────────────────────────
const ev = (id: string, actorId: string, minute: number): ActivityEvent => ({
  id, assetId: 'GR-0001', actorId, action: 'CHECKOUT', occurredAt: `2026-12-01T10:${String(minute).padStart(2, '0')}:00.000Z`, operationId: `op-${id}`,
});
const setEvents = (events: ActivityEvent[]) =>
  act(() => useGearStore.setState((s) => ({ data: { ...s.data, events } })));
const me = () => useGearStore.getState().currentUserId;
const isRow = (id: string) => (el: Element) => el.getAttribute('data-motion-id') === id;

describe('Aktywność — nowe wpisy', () => {
  const base = () => [ev('e1', 'u-kuba', 1), ev('e2', me(), 2)];

  it('nic przy pierwszym renderze i przy przeładowaniu z tymi samymi wpisami', () => {
    setEvents(base());
    render(<ActivityLog />);
    expect(spy.calls).toHaveLength(0);
    setEvents(base().map((e) => ({ ...e }))); // reload: new objects, same ids
    expect(spy.calls).toHaveLength(0);
  });

  it('mój nowy wpis wjeżdża od góry, bez błysku', () => {
    setEvents(base());
    render(<ActivityLog />);
    setEvents([ev('e3', me(), 3), ...base()]);
    const [enter] = on(isRow('e3'));
    expect(enter.frames).toEqual([{ opacity: 0, transform: 'translateY(-10px) scale(0.98)' }, { opacity: 1, transform: 'none' }]);
    expect(enter.opts.duration).toBe(DURATION.list);
    expect(flashes()).toHaveLength(0);
  });

  it('wpis innej osoby (na żywo) dostaje akcentowy błysk', () => {
    setEvents(base());
    render(<ActivityLog />);
    setEvents([ev('e3', 'u-kuba', 3), ...base()]);
    expect(on(isRow('e3'))).toHaveLength(2);
    const [flash] = flashes();
    expect(flash.el.getAttribute('data-motion-id')).toBe('e3');
    expect(flash.frames).toEqual([{ opacity: 0.45 }, { opacity: 0 }]);
    expect(flash.opts).toMatchObject({ duration: DURATION.flash, delay: 120 });
  });

  it('nagły napływ wielu wpisów (powrót po rozłączeniu) nie animuje', () => {
    setEvents(base());
    render(<ActivityLog />);
    setEvents([...Array.from({ length: 8 }, (_, i) => ev(`n${i}`, 'u-kuba', 10 + i)), ...base()]);
    expect(spy.calls).toHaveLength(0);
  });

  it('ograniczony ruch: tylko przenikanie (bez transformacji, ≤ 200 ms)', () => {
    stubReducedMotion(true);
    setEvents(base());
    render(<ActivityLog />);
    setEvents([ev('e3', 'u-kuba', 3), ...base()]);
    expect(spy.calls.length).toBeGreaterThan(0);
    for (const c of spy.calls) {
      expect(c.frames.every((f) => Object.keys(f).every((k) => k === 'opacity' || k === 'offset'))).toBe(true);
      expect(Number(c.opts.duration)).toBeLessThanOrEqual(200);
    }
  });
});

// ── Lista sprzętu ────────────────────────────────────────────────────────────
describe('Lista — nowy sprzęt', () => {
  it('nowy wiersz wjeżdża; przełączenie „Pokaż wycofane” niczego nie animuje', () => {
    render(<ListView />);
    act(() => useGearStore.setState((s) => {
      const a = s.data.assets[0];
      return { data: { ...s.data, assets: [...s.data.assets, { ...a, id: 'GR-NEW', assetCode: 'GR-NEW', name: 'Nowy' }] } };
    }));
    expect(on(isRow('GR-NEW'))[0].frames[0]).toEqual({ opacity: 0, transform: 'translateY(-10px) scale(0.98)' });
    spy.calls.length = 0;
    fireEvent.click(screen.getByLabelText('Pokaż wycofane'));
    expect(spy.calls).toHaveLength(0);
  });
});

// ── Karta sprzętu ────────────────────────────────────────────────────────────
describe('Karta — status i główny przycisk przez rozmycie', () => {
  const inSwap = (c: AnimCall) => !!c.el.closest('.swap');

  it('Dostępny → Pobrany: stary napis gaśnie z rozmyciem (aria-hidden), nowy się wyostrza', async () => {
    render(<AssetCard assetId="GR-0001" />);
    expect(spy.calls).toHaveLength(0);
    await act(() => useGearStore.getState().checkoutAsset('GR-0001'));
    const ghosts = document.querySelectorAll('.swap__ghost');
    expect([...ghosts].map((g) => g.textContent)).toEqual(['Dostępny', 'Pobierz']);
    ghosts.forEach((g) => expect(g).toHaveAttribute('aria-hidden', 'true'));
    const exits = spy.calls.filter((c) => c.el.classList.contains('swap__ghost'));
    expect(exits[0].frames).toEqual([{ opacity: 1, filter: 'blur(0)' }, { opacity: 0, filter: 'blur(3px)' }]);
    expect(exits[0].opts).toMatchObject({ duration: DURATION['status-exit'], fill: 'forwards' });
    const enters = spy.calls.filter((c) => c.el.classList.contains('swap__cur'));
    expect(enters.map((c) => c.el.textContent)).toEqual(['Pobrany', 'Zwróć']);
    expect(enters[0].frames).toEqual([{ opacity: 0, filter: 'blur(3px)', transform: 'scale(0.96)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }]);
    expect(enters[0].opts).toMatchObject({ duration: DURATION.status, delay: 40 });
    // The same button element, now „Zwróć” (the ghost is not part of its name).
    expect(screen.getByRole('button', { name: 'Zwróć' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pobierz/ })).toBeNull();
  });

  it('dwie szybkie zmiany: jeden duch na miejsce, końcowy stan poprawny', async () => {
    render(<AssetCard assetId="GR-0001" />);
    await act(() => useGearStore.getState().checkoutAsset('GR-0001'));
    await act(() => useGearStore.getState().returnAsset('GR-0001', { condition: 'OK' }));
    const ghosts = [...document.querySelectorAll('.swap__ghost')].map((g) => g.textContent);
    expect(ghosts).toEqual(['Pobrany', 'Zwróć']);
    expect(screen.getByRole('button', { name: 'Pobierz' })).toBeInTheDocument();
    expect(spy.calls.filter(inSwap).length).toBeGreaterThan(0);
  });

  it('bez WAAPI (jsdom): żadnych duchów, zwykła podmiana', async () => {
    spy.restore();
    render(<AssetCard assetId="GR-0001" />);
    await act(() => useGearStore.getState().checkoutAsset('GR-0001'));
    expect(document.querySelector('.swap__ghost')).toBeNull();
    expect(screen.getByText('Pobrany')).toBeInTheDocument();
  });
});

describe('Karta — wsunięcie przy zmianie wybranego sprzętu', () => {
  const isCard = (el: Element) => el.classList.contains('asset-card');

  it('z pustego panelu bez opóźnienia, przy podmianie 40 ms; zmiana danych nic nie robi', async () => {
    render(<SidePanelContent />);
    act(() => useGearStore.getState().select({ kind: 'asset', id: 'GR-0001' }));
    const [first] = on(isCard);
    expect(first.frames).toEqual([{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }]);
    expect(first.opts).toMatchObject({ duration: DURATION.panel, delay: 0 });
    act(() => useGearStore.getState().select({ kind: 'asset', id: 'GR-0002' }));
    expect(on(isCard)[1].opts.delay).toBe(40);
    spy.calls.length = 0;
    await act(() => useGearStore.getState().checkoutAsset('GR-0002'));
    expect(on(isCard)).toHaveLength(0);
  });

  it('wybór z klawiatury (Enter na wierszu listy): bez animacji', () => {
    render(<><ListView /><SidePanelContent /></>);
    const row = screen.getByRole('row', { name: /Rode NTG5/ });
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0003' });
    expect(on(isCard)).toHaveLength(0);
  });
});

// ── Zakładki ─────────────────────────────────────────────────────────────────
/** Lays out the tabs 100 px apart (jsdom has no layout); the indicator's rect follows its inline transform. */
function stubTabLayout() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect(this: Element) {
    const r = (left: number, width: number) => ({ left, width, right: left + width, top: 0, bottom: 40, height: 40, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;
    if (this.classList.contains('topbar__tab')) return r([...this.parentElement!.querySelectorAll('.topbar__tab')].indexOf(this) * 100, 100);
    if (this.classList.contains('topbar__indicator')) {
      const t = (this as HTMLElement).style.transform;
      const x = Number(/translateX\(([-\d.]+)px\)/.exec(t)?.[1] ?? 0);
      const s = Number(/scaleX\(([-\d.]+)\)/.exec(t)?.[1] ?? 1);
      return r(x, 100 * s);
    }
    return r(0, 400);
  });
}
const isInd = (el: Element) => el.classList.contains('topbar__indicator');

describe('Zakładki — wskaźnik', () => {
  beforeEach(stubTabLayout);

  it('klik: wskaźnik jedzie z bieżącego miejsca (ease-in-out, --d-tab)', async () => {
    const user = userEvent.setup();
    render(<TopBar />);
    const ind = document.querySelector('.topbar__indicator') as HTMLElement;
    expect(ind.style.transform).toBe('translateX(0px) scaleX(1)');
    expect(spy.calls).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'AKTYWNOŚĆ' }));
    expect(useGearStore.getState().view).toBe('activity');
    const [move] = on(isInd);
    expect(move.frames).toEqual([{ transform: 'translateX(0px) scaleX(1)' }, { transform: 'translateX(200px) scaleX(1)' }]);
    expect(move.opts).toMatchObject({ duration: DURATION.tab, easing: cubicBezier(EASE_IN_OUT) });
    expect(ind.style.transform).toBe('translateX(200px) scaleX(1)');
  });

  it('Enter / spacja i strzałki: przełączenie natychmiast, fokus idzie za zakładką', async () => {
    const user = userEvent.setup();
    render(<TopBar />);
    screen.getByRole('button', { name: 'LISTA' }).focus();
    await user.keyboard('{Enter}');
    expect(useGearStore.getState().view).toBe('list');
    await user.keyboard('{ArrowRight}');
    expect(useGearStore.getState().view).toBe('activity');
    expect(screen.getByRole('button', { name: 'AKTYWNOŚĆ' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(useGearStore.getState().view).toBe('list');
    expect(spy.calls).toHaveLength(0);
    expect((document.querySelector('.topbar__indicator') as HTMLElement).style.transform).toBe('translateX(100px) scaleX(1)');
  });

  it('ograniczony ruch: wskaźnik przeskakuje bez animacji', async () => {
    stubReducedMotion(true);
    const user = userEvent.setup();
    render(<TopBar />);
    await user.click(screen.getByRole('button', { name: 'LISTA' }));
    expect(on(isInd)).toHaveLength(0);
  });
});

describe('Zakładki — przenikanie treści', () => {
  beforeEach(stubTabLayout);
  const isList = (el: Element) => el.classList.contains('list-view');

  it('klik: nowa treść wchodzi z rozmycia 2 px (40 ms), scena gaśnie (--d-fade-exit) i od razu jest inert', async () => {
    const user = userEvent.setup();
    render(<AppShell scene={<div data-testid="scene" />} />);
    await user.click(screen.getByRole('button', { name: 'LISTA' }));
    const [fade] = on(isList);
    expect(fade.frames).toEqual([{ opacity: 0, filter: 'blur(2px)' }, { opacity: 1, filter: 'blur(0)' }]);
    expect(fade.opts).toMatchObject({ duration: DURATION.fade, delay: 40 });
    const sceneWrap = screen.getByTestId('scene').parentElement as HTMLElement;
    const [out] = on((el) => el === sceneWrap);
    expect(out.frames).toEqual([{ opacity: 1 }, { opacity: 0 }]);
    expect(out.opts).toMatchObject({ duration: DURATION['fade-exit'], fill: 'forwards' });
    expect(sceneWrap).toHaveAttribute('inert');
  });

  it('po zgaśnięciu scena nie wraca na klatkę do pełnej widoczności (bez mignięcia pokoju)', async () => {
    // The scene fade-out finishes: it must stay faded (fill: forwards) until it is hidden, not be cancelled first —
    // a cancel restores opacity 1 and the browser painted the room for one frame before React hid it.
    let finish!: () => void;
    const finished = new Promise<void>((r) => { finish = r; });
    const cancels: string[] = [];
    const sceneWrapOf = () => screen.getByTestId('scene').parentElement as HTMLElement;
    spy.restore();
    Element.prototype.animate = vi.fn(function animate(this: Element) {
      const el = this;
      return {
        cancel: () => cancels.push(el === sceneWrapOf() ? `scene, hidden=${el.getAttribute('style')?.includes('visibility: hidden')}` : 'other'),
        finished: el === sceneWrapOf() ? finished : new Promise(() => {}),
      } as unknown as Animation;
    }) as unknown as typeof Element.prototype.animate;
    const user = userEvent.setup();
    render(<AppShell scene={<div data-testid="scene" />} />);
    await user.click(screen.getByRole('button', { name: 'LISTA' }));
    await act(async () => { finish(); await finished; });
    expect(cancels.filter((c) => c.startsWith('scene'))).toEqual([]);
    expect(sceneWrapOf()).toHaveStyle({ visibility: 'hidden' });
  });

  it('z klawiatury: bez przenikania', async () => {
    const user = userEvent.setup();
    render(<AppShell scene={<div data-testid="scene" />} />);
    screen.getByRole('button', { name: 'LISTA' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(spy.calls).toHaveLength(0);
    expect(screen.getByTestId('scene')).not.toBeVisible();
  });
});
