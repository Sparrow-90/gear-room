import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from './Toaster';
import { resetToasts, showToast, TOAST_EXIT_MS, TOAST_MS, useToastStore } from './toastStore';

const live = (c: HTMLElement) => c.querySelector('[aria-live="polite"]')!;
const toasts = (c: HTMLElement) => [...c.querySelectorAll('.toast')];

beforeEach(() => {
  vi.useFakeTimers();
  resetToasts();
});
afterEach(() => {
  resetToasts();
  vi.useRealTimers();
});

describe('Toaster', () => {
  it('region na żywo istnieje przed pierwszym toastem i ogłasza zdanie bez „Zamknij”', () => {
    const { container } = render(<Toaster />);
    expect(live(container)).toBeInTheDocument();
    expect(live(container)).toHaveTextContent('');
    act(() => showToast({ text: 'Pobrano ', strong: 'Sony FX3' }));
    act(() => vi.advanceTimersByTime(150));
    expect(live(container)).toHaveTextContent('Pobrano Sony FX3');
    expect(live(container)).not.toHaveTextContent('Zamknij');
  });

  it('ogłoszenie czeka, aż modalny dialog się zamknie', () => {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.append(dialog);
    const { container } = render(<Toaster />);
    act(() => showToast({ text: 'Zapisano notatkę' }));
    act(() => vi.advanceTimersByTime(300));
    expect(live(container)).toHaveTextContent('');
    dialog.remove();
    act(() => vi.advanceTimersByTime(150));
    expect(live(container)).toHaveTextContent('Zapisano notatkę');
  });

  it('nazwa pogrubiona jako tekst (nie HTML); usterka ma ton „attention”', () => {
    const { container } = render(<Toaster />);
    act(() => showToast({ text: 'Zgłoszono usterkę: ', strong: '<i>x</i>', tone: 'attention' }));
    const t = toasts(container)[0];
    expect(t.querySelector('b')).toHaveTextContent('<i>x</i>');
    expect(t.querySelector('i')).toBeNull();
    expect(t).toHaveAttribute('data-tone', 'attention');
  });

  it('toast nie zabiera fokusu', () => {
    const btn = document.createElement('button');
    document.body.append(btn);
    btn.focus();
    render(<Toaster />);
    act(() => showToast({ text: 'A' }));
    expect(document.activeElement).toBe(btn);
    btn.remove();
  });

  it('„Zamknij” zamyka toast (po wyjściu znika z DOM)', () => {
    const { container } = render(<Toaster />);
    act(() => showToast({ text: 'A' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zamknij' }));
    expect(toasts(container)[0]).toHaveAttribute('data-leaving');
    act(() => vi.advanceTimersByTime(TOAST_EXIT_MS));
    expect(toasts(container)).toHaveLength(0);
  });

  it('Escape na zfokusowanym toaście zamyka go i nie przechodzi dalej (np. do arkusza)', () => {
    const onDoc = vi.fn();
    document.addEventListener('keydown', onDoc);
    render(<Toaster />);
    act(() => showToast({ text: 'A' }));
    const close = screen.getByRole('button', { name: 'Zamknij' });
    close.focus();
    fireEvent.keyDown(close, { key: 'Escape' });
    expect(useToastStore.getState().toasts[0].leaving).toBe(true);
    expect(onDoc.mock.calls[0][0].defaultPrevented).toBe(true);
    document.removeEventListener('keydown', onDoc);
  });

  it('najechanie i fokus wstrzymują odliczanie', () => {
    const { container } = render(<Toaster />);
    act(() => showToast({ text: 'A' }));
    const stack = container.querySelector('.toaster')!;
    fireEvent.pointerEnter(stack);
    act(() => vi.advanceTimersByTime(TOAST_MS * 2));
    expect(toasts(container)[0]).not.toHaveAttribute('data-leaving');
    fireEvent.pointerLeave(stack);
    fireEvent.focus(screen.getByRole('button', { name: 'Zamknij' }));
    act(() => vi.advanceTimersByTime(TOAST_MS * 2));
    expect(toasts(container)[0]).not.toHaveAttribute('data-leaving');
    fireEvent.blur(screen.getByRole('button', { name: 'Zamknij' }));
    act(() => vi.advanceTimersByTime(TOAST_MS));
    expect(toasts(container)[0]).toHaveAttribute('data-leaving');
  });

  it('ukryta karta przeglądarki wstrzymuje odliczanie', () => {
    const { container } = render(<Toaster />);
    act(() => showToast({ text: 'A' }));
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    act(() => vi.advanceTimersByTime(TOAST_MS * 2));
    expect(toasts(container)[0]).not.toHaveAttribute('data-leaving');
    hidden.mockReturnValue('visible');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    act(() => vi.advanceTimersByTime(TOAST_MS));
    expect(toasts(container)[0]).toHaveAttribute('data-leaving');
    hidden.mockRestore();
  });

  it('po zamknięciu najechanego toastu odliczanie reszty rusza (wskaźnik nad niczym)', () => {
    const { container } = render(<Toaster />);
    act(() => showToast({ text: 'A' }));
    act(() => showToast({ text: 'B' }));
    const stack = container.querySelector('.toaster')!;
    fireEvent.pointerEnter(stack);
    fireEvent.click(screen.getAllByRole('button', { name: 'Zamknij' })[1]);
    act(() => vi.advanceTimersByTime(TOAST_EXIT_MS));
    act(() => vi.advanceTimersByTime(TOAST_MS));
    expect(toasts(container)[0]).toHaveAttribute('data-leaving');
  });

  it('ponowne zamontowanie nie ogłasza starego toastu jeszcze raz', () => {
    const first = render(<Toaster />);
    act(() => showToast({ text: 'Pobrano ', strong: 'Sony FX3' }));
    act(() => vi.advanceTimersByTime(150));
    expect(live(first.container)).toHaveTextContent('Pobrano Sony FX3');
    first.unmount();
    const again = render(<Toaster />);
    act(() => vi.advanceTimersByTime(500));
    expect(live(again.container)).toHaveTextContent('');
    act(() => showToast({ text: 'Zapisano notatkę' }));
    act(() => vi.advanceTimersByTime(150));
    expect(live(again.container)).toHaveTextContent('Zapisano notatkę');
  });

  it('po limicie prób nie pisze, dopóki okno jest otwarte; pisze po jego zamknięciu (zdarzenie close)', () => {
    const dialog = document.createElement('dialog');
    document.body.append(dialog);
    dialog.showModal();
    const { container } = render(<Toaster />);
    act(() => showToast({ text: 'Zapisano układ pokoju' }));
    act(() => vi.advanceTimersByTime(10_000));
    expect(live(container)).toHaveTextContent('');
    act(() => dialog.close());
    expect(live(container)).toHaveTextContent('Zapisano układ pokoju');
    dialog.remove();
  });

  it('zamknięcie z klawiatury przenosi fokus na sąsiedni toast, a z ostatniego wraca tam, skąd przyszedł', () => {
    const before = document.createElement('button');
    before.textContent = 'Przed';
    document.body.append(before);
    render(<Toaster />);
    act(() => showToast({ text: 'A' }));
    act(() => showToast({ text: 'B' }));
    before.focus();
    const [closeA, closeB] = screen.getAllByRole('button', { name: 'Zamknij' });
    act(() => closeB.focus());
    fireEvent.keyDown(closeB, { key: 'Escape' });
    expect(document.activeElement).toBe(closeA);
    fireEvent.click(closeA);
    expect(document.activeElement).toBe(before);
    before.remove();
  });

  it('bez elementu do powrotu fokus trafia do głównej kolumny', () => {
    const main = document.createElement('main');
    main.className = 'app-shell__main';
    document.body.append(main);
    render(<Toaster />);
    act(() => showToast({ text: 'A' }));
    const close = screen.getByRole('button', { name: 'Zamknij' });
    act(() => close.focus());
    fireEvent.click(close);
    expect(document.activeElement).toBe(main);
    main.remove();
  });
});
