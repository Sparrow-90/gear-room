import { describe, expect, it } from 'vitest';
import { createShelfSeed as createSeed } from './seed';
import { activeLoan, checkout, openIssue, reportIssue, resolveIssue, returnAsset, setLoanNote } from './rules';
import { slotsFor } from './fixtureTypes';
import type { Fixture, GearState, OpContext } from './types';

function ctx(actorId: string, opId: string): OpContext {
  let n = 0;
  return { actorId, now: '2026-01-01T10:00:00.000Z', operationId: opId, newId: () => `${opId}-id${++n}` };
}
const asset = (s: GearState, id = 'GR-0001') => s.assets.find((a) => a.id === id)!;
function ok(r: ReturnType<typeof checkout>): GearState {
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`);
  return r.state;
}
const checkedOut = () => ok(checkout(createSeed(), 'GR-0001', ctx('u-member', 'op-1')));

describe('rules', () => {
  it('checkout ustawia CHECKED_OUT i tworzy jedno aktywne wypożyczenie', () => {
    const s = checkedOut();
    expect(asset(s).status).toBe('CHECKED_OUT');
    expect(activeLoan(s, 'GR-0001')?.borrowerId).toBe('u-member');
    expect(asset(s).lastSlotId).toBeNull();
    expect(asset(s).version).toBe(2);
  });

  it('drugi checkout tego samego urządzenia → NOT_AVAILABLE', () => {
    expect(checkout(checkedOut(), 'GR-0001', ctx('u-admin', 'op-2'))).toEqual({ ok: false, error: 'NOT_AVAILABLE' });
  });

  it('nieznane urządzenie → UNKNOWN_ASSET', () => {
    expect(checkout(createSeed(), 'GR-9999', ctx('u-member', 'op-1'))).toEqual({ ok: false, error: 'UNKNOWN_ASSET' });
  });

  it('ten sam operationId nie tworzy duplikatu', () => {
    const s = checkedOut();
    const r = checkout(s, 'GR-0001', ctx('u-member', 'op-1'));
    expect(r.ok && r.duplicate).toBe(true);
    const st = ok(r);
    expect(st.loans.length).toBe(1);
    expect(st.events.length).toBe(1);
  });

  it('zwrot NEEDS_ATTENTION blokuje kolejne pobranie', () => {
    const s = ok(returnAsset(checkedOut(), 'GR-0001', { condition: 'NEEDS_ATTENTION', note: 'pęknięty uchwyt' }, ctx('u-member', 'op-2')));
    expect(asset(s).status).toBe('NEEDS_ATTENTION');
    expect(openIssue(s, 'GR-0001')?.description).toBe('pęknięty uchwyt');
    expect(checkout(s, 'GR-0001', ctx('u-admin', 'op-3'))).toEqual({ ok: false, error: 'OPEN_ISSUE' });
  });

  it('zwrot NEEDS_ATTENTION bez notatki używa domyślnego opisu', () => {
    const s = ok(returnAsset(checkedOut(), 'GR-0001', { condition: 'NEEDS_ATTENTION' }, ctx('u-member', 'op-2')));
    expect(openIssue(s, 'GR-0001')?.description).toBe('Zgłoszono przy zwrocie');
  });

  it('zwrot NEEDS_ATTENTION przy istniejącym otwartym zgłoszeniu nie tworzy drugiego (R2), notatka trafia do payloadu', () => {
    let s = ok(reportIssue(checkedOut(), 'GR-0001', 'rysa', ctx('u-member', 'op-2')));
    s = ok(returnAsset(s, 'GR-0001', { condition: 'NEEDS_ATTENTION', note: 'jeszcze luz' }, ctx('u-member', 'op-3')));
    expect(s.issues.filter((i) => i.status === 'OPEN').length).toBe(1);
    expect(s.issues.length).toBe(1);
    expect(s.events.at(-1)?.action).toBe('RETURN');
    expect(s.events.at(-1)?.payload?.note).toBe('jeszcze luz');
    expect(asset(s).status).toBe('NEEDS_ATTENTION');
  });

  it('usterka w trakcie wypożyczenia + zwrot OK → NEEDS_ATTENTION', () => {
    let s = ok(reportIssue(checkedOut(), 'GR-0001', 'rysa', ctx('u-member', 'op-2')));
    expect(asset(s).status).toBe('CHECKED_OUT');
    expect(activeLoan(s, 'GR-0001')).toBeDefined();
    s = ok(returnAsset(s, 'GR-0001', { condition: 'OK' }, ctx('u-member', 'op-3')));
    expect(asset(s).status).toBe('NEEDS_ATTENTION');
  });

  it('reportIssue na dostępnym urządzeniu → NEEDS_ATTENTION; drugie zgłoszenie → ISSUE_ALREADY_OPEN', () => {
    const s = ok(reportIssue(createSeed(), 'GR-0002', 'szum', ctx('u-member', 'op-1')));
    expect(asset(s, 'GR-0002').status).toBe('NEEDS_ATTENTION');
    expect(reportIssue(s, 'GR-0002', 'x', ctx('u-member', 'op-2'))).toEqual({ ok: false, error: 'ISSUE_ALREADY_OPEN' });
  });

  it('członek nie zwraca cudzego sprzętu → NOT_BORROWER', () => {
    const s = ok(checkout(createSeed(), 'GR-0001', ctx('u-admin', 'op-1')));
    expect(returnAsset(s, 'GR-0001', { condition: 'OK' }, ctx('u-member', 'op-2'))).toEqual({ ok: false, error: 'NOT_BORROWER' });
  });

  it('zwrot bez wypożyczenia → NO_ACTIVE_LOAN', () => {
    expect(returnAsset(createSeed(), 'GR-0001', { condition: 'OK' }, ctx('u-admin', 'op-1'))).toEqual({ ok: false, error: 'NO_ACTIVE_LOAN' });
  });

  it('admin zwraca w imieniu członka', () => {
    const s = ok(returnAsset(checkedOut(), 'GR-0001', { condition: 'OK' }, ctx('u-admin', 'op-2')));
    expect(s.events.at(-1)?.payload?.onBehalfOf).toBe('u-member');
    expect(asset(s).status).toBe('AVAILABLE');
    expect(asset(s).lastSlotId).toBe('A-2-1');
    expect(activeLoan(s, 'GR-0001')).toBeUndefined();
  });

  it('zwrot do innego slotu przez członka → SLOT_CHANGE_REQUIRES_ADMIN; przez admina ok', () => {
    const s = checkedOut();
    expect(returnAsset(s, 'GR-0001', { condition: 'OK', slotId: 'A-3-1' }, ctx('u-member', 'op-2'))).toEqual({ ok: false, error: 'SLOT_CHANGE_REQUIRES_ADMIN' });
    const r = ok(returnAsset(s, 'GR-0001', { condition: 'OK', slotId: 'A-3-1' }, ctx('u-admin', 'op-3')));
    expect(asset(r).lastSlotId).toBe('A-3-1');
  });

  it('zwrot przez admina do zajętego slotu → SLOT_OCCUPIED, do nieistniejącego → UNKNOWN_SLOT (R3)', () => {
    const s = checkedOut();
    expect(returnAsset(s, 'GR-0001', { condition: 'OK', slotId: 'A-2-2' }, ctx('u-admin', 'op-2'))).toEqual({ ok: false, error: 'SLOT_OCCUPIED' });
    expect(returnAsset(s, 'GR-0001', { condition: 'OK', slotId: 'B-1-1' }, ctx('u-admin', 'op-2'))).toEqual({ ok: false, error: 'UNKNOWN_SLOT' });
    expect(ok(returnAsset(s, 'GR-0001', { condition: 'OK', slotId: 'A-2-1' }, ctx('u-member', 'op-2'))).assets[0].lastSlotId).toBe('A-2-1');
  });

  it('zwrot przez admina na slot innego rodzaju → SLOT_MOUNT_MISMATCH (po UNKNOWN_SLOT, przed SLOT_OCCUPIED), stan bez zmian', () => {
    const base = checkedOut();
    const hanger: Fixture = { id: 'F-H', type: 'hanger', prefix: 'H', label: 'WIESZAK H', x: 1.25, z: -2.85, rotation: 0 };
    const stand = { id: 'GR-0009', assetCode: 'GR-0009', name: 'Statyw', category: 'light_stand' as const, homeSlotId: 'H-1-1', lastSlotId: 'H-1-1', status: 'AVAILABLE' as const, version: 1 };
    const s: GearState = { ...base, fixtures: [...base.fixtures, hanger], slots: [...base.slots, ...slotsFor(hanger)], assets: [...base.assets, stand] };
    const snapshot = structuredClone(s);
    expect(returnAsset(s, 'GR-0001', { condition: 'OK', slotId: 'H-1-2' }, ctx('u-admin', 'op-2'))).toEqual({ ok: false, error: 'SLOT_MOUNT_MISMATCH' });
    // H-1-1 is both occupied and a hook: the mount check comes first.
    expect(returnAsset(s, 'GR-0001', { condition: 'OK', slotId: 'H-1-1' }, ctx('u-admin', 'op-2'))).toEqual({ ok: false, error: 'SLOT_MOUNT_MISMATCH' });
    expect(returnAsset(s, 'GR-0001', { condition: 'OK', slotId: 'Z-9-9' }, ctx('u-admin', 'op-2'))).toEqual({ ok: false, error: 'UNKNOWN_SLOT' });
    expect(s).toEqual(snapshot);

    const standOut = ok(checkout(s, 'GR-0009', ctx('u-member', 'op-3')));
    expect(returnAsset(standOut, 'GR-0009', { condition: 'OK', slotId: 'A-3-1' }, ctx('u-admin', 'op-4'))).toEqual({ ok: false, error: 'SLOT_MOUNT_MISMATCH' });
    expect(asset(ok(returnAsset(standOut, 'GR-0009', { condition: 'OK', slotId: 'H-1-4' }, ctx('u-admin', 'op-4'))), 'GR-0009').lastSlotId).toBe('H-1-4');
  });

  it('resolveIssue przez członka → NOT_ADMIN', () => {
    const s = ok(reportIssue(createSeed(), 'GR-0001', 'x', ctx('u-member', 'op-1')));
    const id = openIssue(s, 'GR-0001')!.id;
    expect(resolveIssue(s, id, ctx('u-member', 'op-2'))).toEqual({ ok: false, error: 'NOT_ADMIN' });
  });

  it('resolveIssue nieznane zgłoszenie → UNKNOWN_ISSUE', () => {
    expect(resolveIssue(createSeed(), 'nope', ctx('u-admin', 'op-1'))).toEqual({ ok: false, error: 'UNKNOWN_ISSUE' });
  });

  it('resolveIssue przy aktywnym wypożyczeniu → ACTIVE_LOAN', () => {
    const s = ok(reportIssue(checkedOut(), 'GR-0001', 'x', ctx('u-member', 'op-2')));
    const id = openIssue(s, 'GR-0001')!.id;
    expect(resolveIssue(s, id, ctx('u-admin', 'op-3'))).toEqual({ ok: false, error: 'ACTIVE_LOAN' });
  });

  it('resolveIssue przywraca AVAILABLE i checkout znów działa', () => {
    let s = ok(reportIssue(createSeed(), 'GR-0001', 'x', ctx('u-member', 'op-1')));
    s = ok(resolveIssue(s, openIssue(s, 'GR-0001')!.id, ctx('u-admin', 'op-2')));
    expect(asset(s).status).toBe('AVAILABLE');
    expect(s.issues[0].status).toBe('RESOLVED');
    expect(s.issues[0].resolvedAt).toBeDefined();
    expect(checkout(s, 'GR-0001', ctx('u-member', 'op-3')).ok).toBe(true);
  });

  it('reguły nie mutują wejściowego stanu', () => {
    const s = checkedOut();
    const before = JSON.stringify(s);
    ok(returnAsset(s, 'GR-0001', { condition: 'NEEDS_ATTENTION', note: 'n' }, ctx('u-member', 'op-2')));
    ok(reportIssue(s, 'GR-0001', 'x', ctx('u-member', 'op-3')));
    expect(JSON.stringify(s)).toBe(before);
    const seed = createSeed();
    const seedBefore = JSON.stringify(seed);
    ok(checkout(seed, 'GR-0001', ctx('u-member', 'op-4')));
    expect(JSON.stringify(seed)).toBe(seedBefore);
  });
  it.each(['', '   '])('zwrot NEEDS_ATTENTION z pustą notatką (%j) używa domyślnego opisu', (note) => {
    const s = ok(returnAsset(checkedOut(), 'GR-0001', { condition: 'NEEDS_ATTENTION', note }, ctx('u-member', 'op-2')));
    expect(openIssue(s, 'GR-0001')?.description).toBe('Zgłoszono przy zwrocie');
  });

  it('zwrot z pustą notatką przy otwartym zgłoszeniu nie zapisuje note w payloadzie', () => {
    let s = ok(reportIssue(checkedOut(), 'GR-0001', 'rysa', ctx('u-member', 'op-2')));
    s = ok(returnAsset(s, 'GR-0001', { condition: 'NEEDS_ATTENTION', note: '   ' }, ctx('u-member', 'op-3')));
    expect(s.events.at(-1)?.payload).not.toHaveProperty('note');
  });

  it('zwrot przycina notatkę', () => {
    const s = ok(returnAsset(checkedOut(), 'GR-0001', { condition: 'NEEDS_ATTENTION', note: '  luz  ' }, ctx('u-member', 'op-2')));
    expect(openIssue(s, 'GR-0001')?.description).toBe('luz');
  });

  it.each(['', '  '])('zgłoszenie z pustym opisem (%j) dostaje domyślny opis, bez nowego błędu', (description) => {
    const s = ok(reportIssue(createSeed(), 'GR-0001', description, ctx('u-member', 'op-1')));
    expect(openIssue(s, 'GR-0001')?.description).toBe('Zgłoszono usterkę');
    expect(s.events.at(-1)?.payload).toMatchObject({ description: 'Zgłoszono usterkę' });
  });
  describe('ARCHIVED', () => {
    const archived = (s: GearState): GearState => ({
      ...s,
      assets: s.assets.map((a) => (a.id === 'GR-0001' ? { ...a, status: 'ARCHIVED' as const, homeSlotId: null, lastSlotId: null } : a)),
      issues: s.issues.map((i) => (i.assetId === 'GR-0001' ? { ...i, status: 'RESOLVED' as const, resolvedAt: '2026-01-01T10:00:00.000Z' } : i)),
    });

    it('checkout wycofanego → NOT_AVAILABLE', () => {
      expect(checkout(archived(createSeed()), 'GR-0001', ctx('u-admin', 'op-1'))).toEqual({ ok: false, error: 'NOT_AVAILABLE' });
    });

    it('reportIssue wycofanego → NOT_AVAILABLE', () => {
      expect(reportIssue(archived(createSeed()), 'GR-0001', 'x', ctx('u-member', 'op-1'))).toEqual({ ok: false, error: 'NOT_AVAILABLE' });
    });

    it('resolveIssue zgłoszenia wycofanego → NOT_AVAILABLE; członek nadal → NOT_ADMIN', () => {
      const s0 = ok(reportIssue(createSeed(), 'GR-0001', 'x', ctx('u-member', 'op-1')));
      const id = openIssue(s0, 'GR-0001')!.id;
      const s = archived(s0);
      expect(resolveIssue(s, id, ctx('u-admin', 'op-2'))).toEqual({ ok: false, error: 'NOT_AVAILABLE' });
      expect(resolveIssue(s, id, ctx('u-member', 'op-2'))).toEqual({ ok: false, error: 'NOT_ADMIN' });
    });

    it('resolveIssue już zamkniętego zgłoszenia aktywnego sprzętu → UNKNOWN_ISSUE', () => {
      let s = ok(reportIssue(createSeed(), 'GR-0001', 'x', ctx('u-member', 'op-1')));
      const id = openIssue(s, 'GR-0001')!.id;
      s = ok(resolveIssue(s, id, ctx('u-admin', 'op-2')));
      expect(resolveIssue(s, id, ctx('u-admin', 'op-3'))).toEqual({ ok: false, error: 'UNKNOWN_ISSUE' });
      // Intentional order: NOT_ADMIN is checked before the issue's status.
      expect(resolveIssue(s, id, ctx('u-member', 'op-3'))).toEqual({ ok: false, error: 'NOT_ADMIN' });
    });
  });

  describe('notatka przy pobraniu', () => {
    const withNote = (note = '  dla Piotrka ') => ok(checkout(createSeed(), 'GR-0001', ctx('u-member', 'op-1'), note));
    const noteEvents = (s: GearState) => s.events.filter((e) => e.action === 'LOAN_NOTE_UPDATED');

    it('checkout z notatką zapisuje ją (obciętą) w wypożyczeniu i w payloadzie', () => {
      const s = withNote();
      expect(activeLoan(s, 'GR-0001')).toMatchObject({ note: 'dla Piotrka', noteUpdatedAt: '2026-01-01T10:00:00.000Z', noteUpdatedBy: 'u-member' });
      expect(s.events[0].payload).toEqual({ note: 'dla Piotrka' });
    });

    it('checkout bez notatki (też pustej): brak pól i brak payloadu', () => {
      for (const n of [undefined, '   ']) {
        const s = ok(checkout(createSeed(), 'GR-0001', ctx('u-member', 'op-1'), n));
        const loan = activeLoan(s, 'GR-0001')!;
        expect('note' in loan || 'noteUpdatedAt' in loan || 'noteUpdatedBy' in loan).toBe(false);
        expect(s.events[0].payload).toBeUndefined();
      }
    });

    it('za długa notatka przy pobraniu → INVALID_INPUT, stan bez zmian; 200 punktów kodowych przechodzi', () => {
      const seed = createSeed();
      expect(checkout(seed, 'GR-0001', ctx('u-member', 'op-1'), '😀'.repeat(201))).toEqual({ ok: false, error: 'INVALID_INPUT' });
      expect(seed.loans.length).toBe(0);
      expect(checkout(seed, 'GR-0001', ctx('u-member', 'op-1'), '😀'.repeat(200)).ok).toBe(true);
    });

    it('za długa notatka przed duplikatem (jak checkout_asset na serwerze)', () => {
      expect(checkout(checkedOut(), 'GR-0001', ctx('u-member', 'op-1'), 'x'.repeat(300))).toEqual({ ok: false, error: 'INVALID_INPUT' });
    });

    it('setLoanNote: pobierający dodaje notatkę, zdarzenie z before null', () => {
      const s = ok(setLoanNote(checkedOut(), 'GR-0001', '  hej ', ctx('u-member', 'op-2')));
      expect(activeLoan(s, 'GR-0001')).toMatchObject({ note: 'hej', noteUpdatedAt: '2026-01-01T10:00:00.000Z', noteUpdatedBy: 'u-member' });
      const e = noteEvents(s);
      expect(e.length).toBe(1);
      expect(e[0]).toMatchObject({ assetId: 'GR-0001', actorId: 'u-member', operationId: 'op-2' });
      expect(e[0].payload).toEqual({ loanId: 'op-1-id1', before: null, after: 'hej' });
    });

    it('admin zmienia cudzą notatkę: borrower bez zmian, noteUpdatedBy = admin', () => {
      const s = ok(setLoanNote(withNote(), 'GR-0001', 'nowa', ctx('u-admin', 'op-2')));
      expect(activeLoan(s, 'GR-0001')).toMatchObject({ borrowerId: 'u-member', note: 'nowa', noteUpdatedBy: 'u-admin' });
      expect(noteEvents(s)[0].payload).toMatchObject({ before: 'dla Piotrka', after: 'nowa' });
    });

    it('inny członek → NOT_BORROWER', () => {
      const base = checkedOut();
      const s = { ...base, users: [...base.users, { id: 'u-3', name: 'Ewa', role: 'member' as const }] };
      expect(setLoanNote(s, 'GR-0001', 'x', ctx('u-3', 'op-2'))).toEqual({ ok: false, error: 'NOT_BORROWER' });
    });

    it('brak wypożyczenia → NO_ACTIVE_LOAN; nieznane urządzenie → UNKNOWN_ASSET', () => {
      expect(setLoanNote(createSeed(), 'GR-0001', 'x', ctx('u-member', 'op-2'))).toEqual({ ok: false, error: 'NO_ACTIVE_LOAN' });
      expect(setLoanNote(createSeed(), 'GR-9999', 'x', ctx('u-member', 'op-2'))).toEqual({ ok: false, error: 'UNKNOWN_ASSET' });
    });

    it('za długa → INVALID_INPUT (przed UNKNOWN_ASSET)', () => {
      expect(setLoanNote(checkedOut(), 'GR-9999', 'x'.repeat(201), ctx('u-member', 'op-2'))).toEqual({ ok: false, error: 'INVALID_INPUT' });
    });

    it('pusta treść usuwa notatkę (before = stara, after = null, pola note czyste)', () => {
      const s = ok(setLoanNote(withNote(), 'GR-0001', '   ', ctx('u-member', 'op-2')));
      expect(activeLoan(s, 'GR-0001')!.note).toBeUndefined();
      expect(noteEvents(s)[0].payload).toEqual({ loanId: 'op-1-id1', before: 'dla Piotrka', after: null });
    });

    it('ta sama treść (po normalizacji) → ok bez zdarzenia i bez zmiany note_updated_*', () => {
      const before = withNote();
      const later = { ...ctx('u-admin', 'op-2'), now: '2026-02-02T10:00:00.000Z' };
      const s = ok(setLoanNote(before, 'GR-0001', ' dla Piotrka  ', later));
      expect(s).toBe(before);
      expect(ok(setLoanNote(checkedOut(), 'GR-0001', '  ', ctx('u-member', 'op-2')))).toBeDefined();
      expect(noteEvents(ok(setLoanNote(checkedOut(), 'GR-0001', '  ', ctx('u-member', 'op-3')))).length).toBe(0);
    });

    it('duplikat operationId → ok duplicate bez zmian', () => {
      const s = ok(setLoanNote(checkedOut(), 'GR-0001', 'a', ctx('u-member', 'op-2')));
      const r = setLoanNote(s, 'GR-0001', 'b', ctx('u-member', 'op-2'));
      expect(r.ok && r.duplicate).toBe(true);
      expect(ok(r)).toBe(s);
    });

    it('ponowne pobranie po zwrocie → nowe wypożyczenie bez notatki; stara zostaje', () => {
      let s = withNote();
      s = ok(returnAsset(s, 'GR-0001', { condition: 'OK' }, ctx('u-member', 'op-2')));
      s = ok(checkout(s, 'GR-0001', ctx('u-member', 'op-3')));
      expect(activeLoan(s, 'GR-0001')!.note).toBeUndefined();
      expect(s.loans.find((l) => l.returnedAt)!.note).toBe('dla Piotrka');
    });
  });
});
