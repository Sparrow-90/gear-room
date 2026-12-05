import { describe, expect, it } from 'vitest';
import { NOTE_MAX, noteLength, normalizeNote } from './loanNote';

describe('loanNote', () => {
  it('NOTE_MAX = 200', () => expect(NOTE_MAX).toBe(200));
  it('normalizeNote obcina białe znaki ASCII z początku i końca', () => {
    expect(normalizeNote('  dla Piotrka \n')).toBe('dla Piotrka');
    expect(normalizeNote('\t a  b \r\n')).toBe('a  b');
  });
  it('puste, białe i brak → undefined', () => {
    expect(normalizeNote('')).toBeUndefined();
    expect(normalizeNote('  \n\t ')).toBeUndefined();
    expect(normalizeNote(null)).toBeUndefined();
    expect(normalizeNote(undefined)).toBeUndefined();
  });
  it('nie obcina spacji spoza ASCII (jak \\s w PG)', () => {
    expect(normalizeNote(' x')).toBe(' x');
  });
  it('noteLength liczy punkty kodowe', () => {
    expect(noteLength('ł😀')).toBe(2);
    expect(noteLength('')).toBe(0);
  });
});
