import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ActivityEvent } from '../domain/types';
import { useGearStore } from '../store/useGearStore';
import { ActivityLog } from './ActivityLog';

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
    expect(item).toHaveTextContent('Pobranie');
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
    expect(item).toHaveTextContent('Zmiana notatki');
    expect(item.querySelector('del')).toHaveTextContent('stara');
    const quotes = item.querySelectorAll('.note-quote');
    expect(quotes).toHaveLength(2);
    expect(quotes[1]).toHaveTextContent('nowa');
  });

  it('dodanie: tylko nowa', () => {
    load([ev('1', 'LOAN_NOTE_UPDATED', { loanId: 'l', before: null, after: 'nowa' })]);
    const item = screen.getByRole('listitem');
    expect(item).toHaveTextContent('Dodanie notatki');
    expect(item.querySelector('del')).toBeNull();
    expect(item.querySelectorAll('.note-quote')).toHaveLength(1);
  });

  it('usunięcie: tylko stara w <del>', () => {
    load([ev('1', 'LOAN_NOTE_UPDATED', { loanId: 'l', before: 'stara', after: null })]);
    const item = screen.getByRole('listitem');
    expect(item).toHaveTextContent('Usunięcie notatki');
    expect(item.querySelectorAll('.note-quote')).toHaveLength(1);
    expect(within(item).getByText('stara').closest('del')).not.toBeNull();
  });

  it('tekst jest tekstem, nie HTML', () => {
    load([ev('1', 'CHECKOUT', { note: '<b>x</b>' })]);
    expect(screen.getByRole('listitem').querySelector('b')).toBeNull();
    expect(screen.getByText('<b>x</b>')).toBeInTheDocument();
  });
});
