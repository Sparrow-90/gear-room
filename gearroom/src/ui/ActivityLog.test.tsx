import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActivityEvent } from '../domain/types';
import { useGearStore } from '../store/useGearStore';
import { ActivityLog } from './ActivityLog';
import { takeCardFocus } from './cardFocus';

const ev = (id: string, action: ActivityEvent['action'], payload?: Record<string, unknown>): ActivityEvent => ({
  id, assetId: 'GR-0001', actorId: 'u-kuba', action, occurredAt: `2026-12-01T10:0${id}:00.000Z`, operationId: `op${id}`, ...(payload ? { payload } : {}),
});
const load = (events: ActivityEvent[]) => {
  const base = useGearStore.getInitialState().data;
  useGearStore.setState({ data: { ...base, events } });
  render(<ActivityLog />);
};

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
});

describe('ActivityLog — usunięty użytkownik', () => {
  it('zdarzenie bez autora (actorId null) pokazuje Usunięty użytkownik', () => {
    load([{ ...ev('1', 'CHECKOUT'), actorId: null }]);
    expect(screen.getByRole('listitem')).toHaveTextContent('Usunięty użytkownik');
  });
});

describe('ActivityLog — notatki', () => {
  it('CHECKOUT z notatką pokazuje ją pod wpisem', () => {
    load([ev('1', 'CHECKOUT', { note: 'Dla Kasi\ndo piątku' })]);
    const item = screen.getByRole('listitem');
    expect(item).toHaveTextContent('pobranie');
    const quote = item.querySelector('.note-quote') as HTMLElement;
    expect(quote.textContent).toBe('Dla Kasi\ndo piątku');
    expect(item.querySelector('del')).toBeNull();
  });

  it('CHECKOUT bez notatki: brak cytatu', () => {
    load([ev('1', 'CHECKOUT')]);
    expect(screen.getByRole('listitem').querySelector('.note-quote')).toBeNull();
  });

  it('zmiana: stara w <del>, nowa pod nią, etykieta Zmiana notatki', () => {
    load([ev('1', 'LOAN_NOTE_UPDATED', { loanId: 'l', before: 'stara', after: 'nowa' })]);
    const item = screen.getByRole('listitem');
    expect(item).toHaveTextContent('zmiana notatki');
    expect(item.querySelector('del')).toHaveTextContent('stara');
    const quotes = item.querySelectorAll('.note-quote');
    expect(quotes).toHaveLength(2);
    expect(quotes[1]).toHaveTextContent('nowa');
  });

  it('dodanie: tylko nowa', () => {
    load([ev('1', 'LOAN_NOTE_UPDATED', { loanId: 'l', before: null, after: 'nowa' })]);
    const item = screen.getByRole('listitem');
    expect(item).toHaveTextContent('dodanie notatki');
    expect(item.querySelector('del')).toBeNull();
    expect(item.querySelectorAll('.note-quote')).toHaveLength(1);
  });

  it('usunięcie: tylko stara w <del>', () => {
    load([ev('1', 'LOAN_NOTE_UPDATED', { loanId: 'l', before: 'stara', after: null })]);
    const item = screen.getByRole('listitem');
    expect(item).toHaveTextContent('usunięcie notatki');
    expect(item.querySelectorAll('.note-quote')).toHaveLength(1);
    expect(within(item).getByText('stara').closest('del')).not.toBeNull();
  });

  it('tekst jest tekstem, nie HTML', () => {
    load([ev('1', 'CHECKOUT', { note: '<b>x</b>' })]);
    expect(screen.getByRole('listitem').querySelector('.note-quote b')).toBeNull();
    expect(screen.getByText('<b>x</b>')).toBeInTheDocument();
  });
});

/** Local wall-clock time as ISO (any time zone). */
const at = (d: number, h: number, min = 0) => new Date(2026, 11, d, h, min).toISOString();
const evAt = (id: string, occurredAt: string, over: Partial<ActivityEvent> = {}): ActivityEvent => ({
  id, assetId: 'GR-0001', actorId: 'u-member', action: 'CHECKOUT', occurredAt, operationId: `op${id}`, ...over,
});

describe('ActivityLog — zdania, dni, czas', () => {
  beforeEach(() => {
    // Only Date: userEvent keeps its real timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 12, 15, 0));
  });
  afterEach(() => vi.useRealTimers());

  it('a row reads as a sentence with neutral nouns: who · what · gear, the code as a muted aside', () => {
    load([evAt('1', at(12, 14, 48))]);
    const item = screen.getByRole('listitem');
    expect(item.querySelector('.activity__line')).toHaveTextContent('Kuba · pobranie · Sony FX3 GR-0001');
    expect(item).not.toHaveTextContent(/pobrał/);
    expect(within(item).getByText('Sony FX3').tagName).toBe('B');
    expect(within(item).getByText('GR-0001')).toHaveClass('activity__code');
  });

  it('days get headers: Dziś, Wczoraj, then a date with a genitive month', () => {
    load([evAt('1', at(12, 14)), evAt('2', at(11, 22, 40)), evAt('3', at(5, 9))]);
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Dziś', 'Wczoraj', '5 grudnia']);
    // Day groups are headed sections, not landmarks.
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.getByRole('heading', { level: 3, name: 'Wczoraj' }).nextElementSibling?.tagName).toBe('UL');
  });

  it('today relative, older days the clock time; the full date for screen readers and in the title', () => {
    load([evAt('1', at(12, 14, 48)), evAt('2', at(11, 22, 40))]);
    const [today, older] = screen.getAllByRole('listitem').map((li) => li.querySelector('time') as HTMLElement);
    expect(today).toHaveTextContent(/^12 min temu,/);
    expect(older.firstChild?.textContent).toBe('22:40');
    expect(older.getAttribute('title')).toMatch(/22:40/);
    expect(older.querySelector('.visually-hidden')?.textContent).toMatch(/11\.12\.2026/);
  });

  it('a row about existing gear opens its card and hands it the focus', async () => {
    const user = userEvent.setup();
    load([evAt('1', at(12, 14))]);
    await user.click(within(screen.getByRole('listitem')).getByRole('button'));
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0001' });
    expect(takeCardFocus('asset:GR-0001')).toBe(true);
  });

  it('an unreadable timestamp: no <time> and no hidden date text', () => {
    load([evAt('1', 'nonsense')]);
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('Bez daty');
    const item = screen.getByRole('listitem');
    expect(item.querySelector('time')).toBeNull();
    expect(item).not.toHaveTextContent('—');
  });

  it('an event without gear (layout saved, deleted gear) is plain text, not a button', () => {
    load([evAt('1', at(12, 14), { assetId: undefined, action: 'LAYOUT_SAVED' }), evAt('2', at(12, 13), { assetId: 'GR-9999' })]);
    const [layout, gone] = screen.getAllByRole('listitem');
    expect(layout).toHaveTextContent('Kuba · zapis układu');
    expect(within(layout).queryByRole('button')).toBeNull();
    expect(within(gone).queryByRole('button')).toBeNull();
  });

  it('a run of the same event by one person folds into „N szt.” with „lista”', async () => {
    const user = userEvent.setup();
    const ids = ['GR-0001', 'GR-0002', 'GR-0003'];
    load(ids.map((assetId, i) => evAt(`${i + 1}`, at(11, 22, 31 - i), { assetId, action: 'ASSET_CREATED', actorId: 'u-admin' })));
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent(/· dodanie sprzętu · 3 szt\./);
    const more = within(rows[0]).getByRole('button', { name: /^lista/ });
    // Constant name starting with the visible word, naming the run; aria-expanded carries the state.
    expect(more).toHaveAccessibleName('lista: Ola · dodanie sprzętu, 3 szt.');
    expect(document.getElementById(more.getAttribute('aria-controls') as string)?.children).toHaveLength(0);
    expect(more).toHaveAttribute('aria-expanded', 'false');
    await user.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    expect(more).toHaveAccessibleName('lista: Ola · dodanie sprzętu, 3 szt.');
    const list = document.getElementById(more.getAttribute('aria-controls') as string) as HTMLElement;
    const entries = within(list).getAllByRole('button');
    expect(entries.map((b) => b.textContent)).toEqual(['Sony FX3 GR-0001', 'Sony FE 24-70 GM II GR-0002', 'Rode NTG5 GR-0003']);
    await user.click(entries[2]);
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0003' });
  });

  it('the run stays open when a newer same event joins it', async () => {
    const user = userEvent.setup();
    const base = ['GR-0001', 'GR-0002', 'GR-0003'].map((assetId, i) => evAt(`${i + 1}`, at(12, 10, 30 - i), { assetId, action: 'RETURN' }));
    load(base);
    await user.click(screen.getByRole('button', { name: /^lista/ }));
    act(() => useGearStore.setState((s) => ({ data: { ...s.data, events: [...s.data.events, evAt('9', at(12, 10, 40), { assetId: 'GR-0004', action: 'RETURN' })] } })));
    const rows = document.querySelectorAll('.activity__item');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent('4 szt.');
    expect(screen.getByRole('button', { name: /^lista/ })).toHaveAttribute('aria-expanded', 'true');
  });
});
