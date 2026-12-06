import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createShelfSeed } from '../domain/seed';
import { useGearStore } from '../store/useGearStore';
import { BuildLibrary } from './BuildLibrary';
import { BuildToolbar } from './BuildToolbar';

const st = () => useGearStore.getState();
const ORDER = [
  ['shelf', 'Regał'],
  ['cabinet', 'Szafa'],
  ['table', 'Stół'],
  ['case', 'Walizka'],
  ['hanger', 'Wieszak'],
  ['pegboard', 'Tablica'],
  ['stand_box', 'Box'],
] as const;

const stubMobile = (mobile: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: mobile, media: query, addEventListener: () => {}, removeEventListener: () => {} }));

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState({ ...useGearStore.getInitialState(), data: createShelfSeed() });
  stubMobile(false);
  act(() => {
    st().setCurrentUser('u-admin');
    st().enterBuild();
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('BuildLibrary — kafelki mebli', () => {
  it('grupa „Dodaj moduł” ma 7 kafelków w kolejności, z miniaturą i podpisem', () => {
    render(<BuildLibrary />);
    const group = screen.getByRole('group', { name: 'Dodaj moduł' });
    const buttons = within(group).getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Dodaj regał', 'Dodaj szafę', 'Dodaj stół', 'Dodaj walizkę', 'Dodaj wieszak', 'Dodaj tablicę', 'Dodaj box']);
    buttons.forEach((b, i) => {
      const [type, label] = ORDER[i];
      const img = b.querySelector('img')!;
      expect(img).toHaveAttribute('src', `/fixtures/${type}.png`);
      expect(img).toHaveAttribute('alt', '');
      expect(b).toHaveTextContent(label);
    });
  });

  it('„Dodaj regał” dodaje regał (pierwsze wolne miejsce) i go wybiera', async () => {
    const user = userEvent.setup();
    render(<BuildLibrary />);
    await user.click(screen.getByRole('button', { name: 'Dodaj regał' }));
    const added = st().build!.draft.at(-1)!;
    expect(added).toMatchObject({ type: 'shelf', rotation: 0 });
    expect(st().build!.selectedId).toBe(added.id);
  });

  it('„Dodaj tablicę” dodaje tablicę przy ścianie', async () => {
    const user = userEvent.setup();
    render(<BuildLibrary />);
    await user.click(screen.getByRole('button', { name: 'Dodaj tablicę' }));
    expect(st().build!.draft.at(-1)).toMatchObject({ type: 'pegboard', rotation: 0 });
  });

  it('brak miejsca → komunikat w pasku; znika, gdy draft się zmieni', async () => {
    const user = userEvent.setup();
    render(<><BuildToolbar /><BuildLibrary /></>);
    act(() => {
      while (st().addDraftFixture('table'));
    });
    // The loop's own failed add already counts: start from a changed draft.
    act(() => st().removeDraftFixture(st().build!.draft.at(-1)!.id));
    act(() => { st().addDraftFixture('table'); });
    expect(screen.getByRole('status')).toHaveTextContent('');
    await user.click(screen.getByRole('button', { name: 'Dodaj stół' }));
    expect(screen.getByRole('status')).toHaveTextContent('Brak wolnego miejsca w pokoju');
    act(() => st().removeDraftFixture(st().build!.draft.at(-1)!.id));
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('wieszak bez miejsca na ścianach → komunikat', async () => {
    const user = userEvent.setup();
    render(<><BuildToolbar /><BuildLibrary /></>);
    await user.click(screen.getByRole('button', { name: 'Dodaj wieszak' }));
    expect(st().build!.draft.at(-1)).toMatchObject({ type: 'hanger', rotation: 0, x: -3.25 });
    act(() => {
      while (st().addDraftFixture('hanger'));
    });
    await user.click(screen.getByRole('button', { name: 'Dodaj wieszak' }));
    expect(screen.getByRole('status')).toHaveTextContent('Brak wolnego miejsca w pokoju');
  });

  it('poza trybem budowy kafelków nie ma', () => {
    act(() => st().exitBuild());
    render(<BuildLibrary />);
    expect(screen.queryByRole('group', { name: 'Dodaj moduł' })).not.toBeInTheDocument();
  });

  it('na telefonie kafelków nie ma', () => {
    stubMobile(true);
    render(<BuildLibrary />);
    expect(screen.queryByRole('group', { name: 'Dodaj moduł' })).not.toBeInTheDocument();
  });

  it('pasek trybu budowy nie ma już przycisków mebli', () => {
    render(<BuildToolbar />);
    expect(screen.queryByRole('group', { name: 'Dodaj moduł' })).not.toBeInTheDocument();
    for (const [, label] of ORDER) expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
  });
});

describe('BuildLibrary — wysypywanie kafelków', () => {
  type AnimateCall = [Keyframe[], KeyframeAnimationOptions];
  let animate: ReturnType<typeof vi.fn>;
  const cancel = vi.fn();
  beforeEach(() => {
    animate = vi.fn(() => ({ cancel }));
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true, writable: true });
  });
  afterEach(() => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
    cancel.mockClear();
  });
  const calls = () => animate.mock.calls as unknown as AnimateCall[];

  it('każdy kafelek wjeżdża z opóźnieniem z --stagger, 360 ms, z obrotem', () => {
    render(<BuildLibrary />);
    expect(animate).toHaveBeenCalledTimes(7);
    expect(calls().map(([, o]) => o.delay)).toEqual([0, 70, 155, 215, 295, 360, 435]);
    const rot = [-1.6, 1.3, -0.9, 1.8, -1.3, 1.0, -1.5];
    calls().forEach(([frames, o], i) => {
      expect(o).toMatchObject({ duration: 360, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
      expect(frames[0]).toEqual({ opacity: 0, transform: `translateY(16px) rotate(${rot[i]}deg) scale(0.96)` });
      expect(frames[1]).toEqual({ opacity: 1, transform: 'none' });
    });
    // Animated elements are the tiles themselves, in order.
    expect(animate.mock.contexts.map((el) => (el as HTMLElement).getAttribute('aria-label'))).toEqual([
      'Dodaj regał', 'Dodaj szafę', 'Dodaj stół', 'Dodaj walizkę', 'Dodaj wieszak', 'Dodaj tablicę', 'Dodaj box',
    ]);
  });

  it('klik w kafelek nie odtwarza wejścia ponownie; nowe wejście w tryb budowy — tak', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<BuildLibrary />);
    await user.click(screen.getByRole('button', { name: 'Dodaj regał' }));
    expect(animate).toHaveBeenCalledTimes(7);
    act(() => st().exitBuild());
    rerender(<BuildLibrary />);
    expect(cancel).toHaveBeenCalledTimes(7);
    act(() => st().enterBuild());
    rerender(<BuildLibrary />);
    expect(animate).toHaveBeenCalledTimes(14);
  });

  it('ograniczony ruch → samo przenikanie, bez transformu i opóźnień, ≤ 200 ms', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    render(<BuildLibrary />);
    expect(animate).toHaveBeenCalledTimes(7);
    for (const [frames, o] of calls()) {
      for (const f of frames) expect(f).not.toHaveProperty('transform');
      expect(frames).toEqual([{ opacity: 0 }, { opacity: 1 }]);
      expect(o.delay ?? 0).toBe(0);
      expect(o.duration).toBeLessThanOrEqual(200);
    }
  });

  it('bez Element.animate (jsdom) kafelki działają normalnie', async () => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
    const user = userEvent.setup();
    render(<BuildLibrary />);
    await user.click(screen.getByRole('button', { name: 'Dodaj szafę' }));
    expect(st().build!.draft.at(-1)).toMatchObject({ type: 'cabinet' });
  });
});
