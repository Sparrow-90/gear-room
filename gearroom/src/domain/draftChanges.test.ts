import { describe, expect, it } from 'vitest';
import { draftChangeCount } from './draftChanges';
import type { Fixture } from './types';

const A: Fixture = { id: 'F-A', type: 'shelf', prefix: 'A', label: 'REGAŁ A', x: 0, z: 0, rotation: 0 };
const B: Fixture = { id: 'F-B', type: 'cabinet', prefix: 'B', label: 'Szafa B', x: 2, z: 1, rotation: 90 };
const saved = [A, B];

describe('draftChangeCount', () => {
  it('bez zmian daje 0 (także dla kopii modułów)', () => {
    expect(draftChangeCount(saved.map((f) => ({ ...f })), saved)).toBe(0);
  });

  it('dodany moduł liczy się jako 1', () => {
    const C: Fixture = { ...A, id: 'F-C', prefix: 'C', label: 'Regał C', x: -2 };
    expect(draftChangeCount([...saved, C], saved)).toBe(1);
  });

  it('usunięty moduł liczy się jako 1', () => {
    expect(draftChangeCount([A], saved)).toBe(1);
  });

  it('jeden przesunięty i jeden obrócony moduł dają 2', () => {
    expect(draftChangeCount([{ ...A, x: 1 }, { ...B, rotation: 180 }], saved)).toBe(2);
  });

  it('ten sam moduł przesunięty i obrócony daje 1', () => {
    expect(draftChangeCount([{ ...A, z: 2, rotation: 90 }, B], saved)).toBe(1);
  });

  it('zmiana nazwy lub typu to zmiana modułu', () => {
    expect(draftChangeCount([{ ...A, label: 'Inny' }, { ...B, type: 'table' }], saved)).toBe(2);
  });
});
