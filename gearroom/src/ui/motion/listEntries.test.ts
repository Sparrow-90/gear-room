import { describe, expect, it } from 'vitest';
import { BURST_MAX, diffEntries } from './listEntries';

const items = (...ids: string[]) => ids.map((id) => ({ id, actorId: id.startsWith('o') ? 'u-ola' : 'u-me' }));

describe('diffEntries — które wpisy są nowe i które na żywo', () => {
  it('pierwszy render (null): nic nowego, zapamiętuje wszystkie', () => {
    const d = diffEntries(null, items('a', 'b'), 'u-me');
    expect(d.added).toEqual([]);
    expect([...d.seen]).toEqual(['a', 'b']);
  });

  it('pierwsze dane po pustym starcie (online): zasiew, bez animacji', () => {
    expect(diffEntries(new Set(), items('a', 'b'), 'u-me').added).toEqual([]);
  });

  it('przeładowanie z tymi samymi id (nowe obiekty): nic nowego', () => {
    const d = diffEntries(new Set(['a', 'b']), items('b', 'a'), 'u-me');
    expect(d.added).toEqual([]);
    expect(d.live).toEqual([]);
  });

  it('mój nowy wpis: wjeżdża, bez błysku', () => {
    const d = diffEntries(new Set(['a', 'b']), items('c', 'a', 'b'), 'u-me');
    expect(d.added).toEqual(['c']);
    expect(d.live).toEqual([]);
  });

  it('wpis innej osoby: wjeżdża i błyska', () => {
    const d = diffEntries(new Set(['a', 'b']), items('o1', 'a', 'b'), 'u-me');
    expect(d.added).toEqual(['o1']);
    expect(d.live).toEqual(['o1']);
  });

  it('bez autora (np. wiersz sprzętu): nigdy na żywo', () => {
    expect(diffEntries(new Set(['a']), [{ id: 'x' }, { id: 'a' }], 'u-me').live).toEqual([]);
  });

  it(`więcej niż ${BURST_MAX} naraz (powrót po rozłączeniu): zasiew, bez animacji`, () => {
    const many = Array.from({ length: BURST_MAX + 1 }, (_, i) => `n${i}`);
    const d = diffEntries(new Set(['a']), items(...many, 'a'), 'u-me');
    expect(d.added).toEqual([]);
    expect(d.seen.has('n0')).toBe(true);
  });

  it(`dokładnie ${BURST_MAX} nowych: jeszcze animowane`, () => {
    const some = Array.from({ length: BURST_MAX }, (_, i) => `n${i}`);
    expect(diffEntries(new Set(['a']), items(...some, 'a'), 'u-me').added).toHaveLength(BURST_MAX);
  });

  it('całkiem inny zestaw (zmiana organizacji / trybu): zasiew, bez animacji', () => {
    expect(diffEntries(new Set(['a', 'b']), items('c'), 'u-me').added).toEqual([]);
  });
});
