import { describe, expect, it } from 'vitest';
import { createSeed } from './seed';
import { activeLoan, checkout, openIssue, reportIssue, resolveIssue, returnAsset } from './rules';
import type { GearState, OpContext } from './types';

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
});
