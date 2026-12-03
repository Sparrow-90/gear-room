import { describe, expect, it } from 'vitest';
import type { ActivityEvent } from '../domain/types';
import { noteEventLabel } from './eventLabels';

const ev = (action: ActivityEvent['action'], payload?: Record<string, unknown>): ActivityEvent =>
  ({ id: 'e', actorId: 'u', action, occurredAt: 't', operationId: 'o', payload });

describe('noteEventLabel', () => {
  it('before null → Dodanie notatki', () => expect(noteEventLabel(ev('LOAN_NOTE_UPDATED', { before: null, after: 'a' }))).toBe('Dodanie notatki'));
  it('after null → Usunięcie notatki', () => expect(noteEventLabel(ev('LOAN_NOTE_UPDATED', { before: 'a', after: null }))).toBe('Usunięcie notatki'));
  it('inaczej → Zmiana notatki', () => expect(noteEventLabel(ev('LOAN_NOTE_UPDATED', { before: 'a', after: 'b' }))).toBe('Zmiana notatki'));
  it('inne akcje → ACTION_LABEL', () => expect(noteEventLabel(ev('CHECKOUT'))).toBe('Pobranie'));
});
