import { describe, expect, it } from 'vitest';
import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import { LABEL_CHARACTERS } from './labelCharacters';

describe('LABEL_CHARACTERS', () => {
  it('obejmuje A–Z, a–z, 0–9, polskie litery, spację i ·-—.,()', () => {
    const required = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789ĄĆĘŁŃÓŚŹŻąćęłńóśźż ·-—.,()';
    for (const ch of required) expect(LABEL_CHARACTERS).toContain(ch);
  });

  it('obejmuje domyślne nazwy wszystkich typów modułów', () => {
    for (const { label } of Object.values(FIXTURE_TYPES)) {
      for (const ch of `${label} AB`) expect(LABEL_CHARACTERS).toContain(ch);
    }
  });
});
