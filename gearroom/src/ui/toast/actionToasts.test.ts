import { describe, expect, it } from 'vitest';
import { createSeed } from '../../domain/seed';
import type { GearState } from '../../domain/types';
import { archivedToast, checkoutToast, createdToast, editedToast, noteToast, reportToast, resolveToast, returnToast } from './actionToasts';
import { toastText } from './toastStore';

const seed = createSeed();
const a = seed.assets[0];
const home = seed.slots.find((s) => s.id === a.homeSlotId)!;
const other = seed.slots.find((s) => s.id !== a.homeSlotId)!;
const withAsset = (patch: Partial<typeof a>): GearState => ({ ...seed, assets: seed.assets.map((x) => (x.id === a.id ? { ...x, ...patch } : x)) });

describe('actionToasts', () => {
  it('pobranie, usterka (akcent), zamknięcie zgłoszenia, edycja, wycofanie: nazwa pogrubiona', () => {
    expect(checkoutToast(seed, a.id)).toEqual({ text: 'Pobrano ', strong: a.name });
    expect(reportToast(seed, a.id)).toEqual({ text: 'Zgłoszono usterkę: ', strong: a.name, tone: 'attention' });
    expect(toastText(resolveToast(seed, a.id))).toBe(`Zamknięto zgłoszenie: ${a.name}`);
    expect(toastText(editedToast(seed, a.id))).toBe(`Zapisano zmiany: ${a.name}`);
    expect(toastText(archivedToast(seed, a.id))).toBe(`Wycofano z użytku: ${a.name}`);
  });

  it('zwrot: miejsce, na które sprzęt faktycznie wrócił (lastSlotId), inaczej domowe', () => {
    expect(returnToast(withAsset({ lastSlotId: other.id }), a.id)).toEqual({ text: 'Zwrócono ', strong: a.name, after: ` na ${other.label}` });
    expect(toastText(returnToast(withAsset({ lastSlotId: null }), a.id))).toBe(`Zwrócono ${a.name} na ${home.label}`);
    // The slot the return asked for wins over data a failed reload left stale.
    expect(toastText(returnToast(withAsset({ lastSlotId: home.id }), a.id, other.id))).toBe(`Zwrócono ${a.name} na ${other.label}`);
  });

  it('dodanie: z miejscem albo bez', () => {
    expect(toastText(createdToast(seed, a.id))).toBe(`Dodano ${a.name} na ${home.label}`);
    expect(toastText(createdToast(withAsset({ homeSlotId: null }), a.id))).toBe(`Dodano ${a.name}`);
  });

  it('nieznany sprzęt: tekst bez nazwy', () => {
    expect(checkoutToast(seed, 'nope')).toEqual({ text: 'Pobrano sprzęt' });
    expect(reportToast(seed, 'nope')).toEqual({ text: 'Zgłoszono usterkę', tone: 'attention' });
    expect(returnToast(seed, 'nope')).toEqual({ text: 'Zwrócono sprzęt' });
  });

  it('notatka: zapis albo usunięcie', () => {
    expect(noteToast('na zdjęcia')).toEqual({ text: 'Zapisano notatkę' });
    expect(noteToast('')).toEqual({ text: 'Usunięto notatkę' });
  });
});
