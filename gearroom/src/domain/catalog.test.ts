import { describe, expect, it } from 'vitest';
import { createShelfSeed as createSeed } from './seed';
import { checkout, openIssue, reportIssue, resolveIssue } from './rules';
import { archiveAsset, createAsset, nextAssetCode, updateAsset } from './catalog';
import { occupiedSlotIds } from './occupancy';
import { slotsFor } from './fixtureTypes';
import type { Fixture, GearState, OpContext, RuleResult } from './types';

function ctx(actorId: string, opId: string): OpContext {
  let n = 0;
  return { actorId, now: '2026-01-01T10:00:00.000Z', operationId: opId, newId: () => `${opId}-id${++n}` };
}
function ok(r: RuleResult): GearState {
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`);
  return r.state;
}
const asset = (s: GearState, id = 'GR-0001') => s.assets.find((a) => a.id === id)!;
const admin = (op: string) => ctx('u-admin', op);

describe('occupiedSlotIds', () => {
  it('createAsset przyjmuje kategorię wireless', () => {
    const r = createAsset(createSeed(), { name: 'Rode Wireless GO', category: 'wireless', homeSlotId: 'A-3-1' }, admin('op-1'));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.assets.at(-1)!.category).toBe('wireless');
  });

  it('liczy slot domowy i ostatni sprzętu nie-ARCHIVED, z pominięciem wskazanego', () => {
    const s = createSeed();
    expect(occupiedSlotIds(s)).toEqual(new Set(['A-2-1', 'A-2-2', 'A-1-3']));
    expect(occupiedSlotIds(s, 'GR-0001')).toEqual(new Set(['A-2-2', 'A-1-3']));
  });
});

describe('createAsset', () => {
  it('tworzy GR-0004 AVAILABLE w wolnym slocie', () => {
    const seed = createSeed();
    expect(nextAssetCode(seed)).toBe('GR-0004');
    const s = ok(createAsset(seed, { name: '  Aputure 300d ', category: 'light', serial: ' SN-1 ', homeSlotId: 'A-3-1' }, admin('op-1')));
    const a = s.assets[3];
    expect(a).toEqual({
      id: 'op-1-id1', assetCode: 'GR-0004', name: 'Aputure 300d', category: 'light', serial: 'SN-1',
      homeSlotId: 'A-3-1', lastSlotId: 'A-3-1', status: 'AVAILABLE', version: 1,
    });
    expect(s.events.map((e) => [e.action, e.assetId])).toEqual([['ASSET_CREATED', 'op-1-id1']]);
    expect(seed).toEqual(createSeed());
  });

  it('zajęty slot → SLOT_OCCUPIED', () => {
    expect(createAsset(createSeed(), { name: 'X', category: 'lens', homeSlotId: 'A-2-1' }, admin('op-1')))
      .toEqual({ ok: false, error: 'SLOT_OCCUPIED' });
  });

  it('brak slotu → UNKNOWN_SLOT', () => {
    expect(createAsset(createSeed(), { name: 'X', category: 'lens', homeSlotId: 'Z-9-9' }, admin('op-1')))
      .toEqual({ ok: false, error: 'UNKNOWN_SLOT' });
  });

  it('pusta nazwa → EMPTY_NAME', () => {
    expect(createAsset(createSeed(), { name: '   ', category: 'lens', homeSlotId: 'A-3-1' }, admin('op-1')))
      .toEqual({ ok: false, error: 'EMPTY_NAME' });
  });

  it('członek → NOT_ADMIN', () => {
    expect(createAsset(createSeed(), { name: 'X', category: 'lens', homeSlotId: 'A-3-1' }, ctx('u-member', 'op-1')))
      .toEqual({ ok: false, error: 'NOT_ADMIN' });
  });

  it('ten sam operationId → duplicate: true', () => {
    const s = ok(createAsset(createSeed(), { name: 'X', category: 'lens', homeSlotId: 'A-3-1' }, admin('op-1')));
    expect(createAsset(s, { name: 'X', category: 'lens', homeSlotId: 'A-3-2' }, admin('op-1'))).toEqual({ ok: true, state: s, duplicate: true });
  });
});

describe('kategoria sprzętu → INVALID_INPUT', () => {
  it('createAsset z nieznaną kategorią', () => {
    const s = createSeed();
    const input = { name: 'X', category: 'drone' as never, homeSlotId: 'A-3-1' };
    expect(createAsset(s, input, admin('op-1'))).toEqual({ ok: false, error: 'INVALID_INPUT' });
    expect(createAsset(s, input, ctx('u-member', 'op-2'))).toEqual({ ok: false, error: 'NOT_ADMIN' });
  });

  it('updateAsset z nieznaną kategorią', () => {
    const s = createSeed();
    expect(updateAsset(s, 'GR-0001', { category: 'drone' as never }, admin('op-1'))).toEqual({ ok: false, error: 'INVALID_INPUT' });
    expect(updateAsset(s, 'GR-0001', { category: 'toString' as never }, admin('op-2'))).toEqual({ ok: false, error: 'INVALID_INPUT' });
  });
});

describe('updateAsset', () => {
  it('zmiana nazwy', () => {
    const s = ok(updateAsset(createSeed(), 'GR-0001', { name: ' Sony FX3 #2 ' }, admin('op-1')));
    expect(asset(s).name).toBe('Sony FX3 #2');
    expect(asset(s).version).toBe(2);
    expect(s.events.map((e) => e.action)).toEqual(['ASSET_UPDATED']);
  });

  it('patch bez faktycznej zmiany → ok, ten sam stan, bez zdarzenia i wersji (R4)', () => {
    const seed = createSeed();
    const r = updateAsset(seed, 'GR-0001', { name: ' Sony FX3 ', category: 'camera', homeSlotId: 'A-2-1' }, admin('op-1'));
    expect(r).toEqual({ ok: true, state: seed });
    expect(r.ok && r.state).toBe(seed);
  });

  it('przeniesienie domu do wolnego slotu przenosi też lastSlotId, gdy sprzęt nie jest pobrany', () => {
    const s = ok(updateAsset(createSeed(), 'GR-0001', { homeSlotId: 'A-3-3' }, admin('op-1')));
    expect(asset(s).homeSlotId).toBe('A-3-3');
    expect(asset(s).lastSlotId).toBe('A-3-3');
  });

  it('przeniesienie domu pobranego sprzętu zostawia lastSlotId', () => {
    let s = ok(checkout(createSeed(), 'GR-0001', ctx('u-member', 'op-1')));
    s = ok(updateAsset(s, 'GR-0001', { homeSlotId: 'A-3-3' }, admin('op-2')));
    expect(asset(s).homeSlotId).toBe('A-3-3');
    expect(asset(s).lastSlotId).toBeNull();
  });

  it('zajęty cel → SLOT_OCCUPIED', () => {
    expect(updateAsset(createSeed(), 'GR-0001', { homeSlotId: 'A-2-2' }, admin('op-1'))).toEqual({ ok: false, error: 'SLOT_OCCUPIED' });
  });

  it('ARCHIVED → NOT_AVAILABLE', () => {
    const s = ok(archiveAsset(createSeed(), 'GR-0001', admin('op-1')));
    expect(updateAsset(s, 'GR-0001', { name: 'Y' }, admin('op-2'))).toEqual({ ok: false, error: 'NOT_AVAILABLE' });
  });

  it('pusta nazwa → EMPTY_NAME; członek → NOT_ADMIN', () => {
    expect(updateAsset(createSeed(), 'GR-0001', { name: ' ' }, admin('op-1'))).toEqual({ ok: false, error: 'EMPTY_NAME' });
    expect(updateAsset(createSeed(), 'GR-0001', { name: 'Y' }, ctx('u-member', 'op-1'))).toEqual({ ok: false, error: 'NOT_ADMIN' });
  });
});

describe('archiveAsset', () => {
  it('CHECKED_OUT → ACTIVE_LOAN', () => {
    const s = ok(checkout(createSeed(), 'GR-0001', ctx('u-member', 'op-1')));
    expect(archiveAsset(s, 'GR-0001', admin('op-2'))).toEqual({ ok: false, error: 'ACTIVE_LOAN' });
  });

  it('AVAILABLE → ARCHIVED, sloty null, slot wolny dla createAsset', () => {
    const s = ok(archiveAsset(createSeed(), 'GR-0001', admin('op-1')));
    expect(asset(s)).toMatchObject({ status: 'ARCHIVED', homeSlotId: null, lastSlotId: null, version: 2 });
    expect(s.events[0]).toMatchObject({ action: 'ASSET_ARCHIVED', assetId: 'GR-0001', payload: { formerSlotId: 'A-2-1' } });
    expect(occupiedSlotIds(s).has('A-2-1')).toBe(false);
    const s2 = ok(createAsset(s, { name: 'Nowa', category: 'camera', homeSlotId: 'A-2-1' }, admin('op-2')));
    expect(s2.assets[3]).toMatchObject({ assetCode: 'GR-0004', homeSlotId: 'A-2-1' });
  });

  it('NEEDS_ATTENTION → zgłoszenie zamknięte, potem resolveIssue i checkout → NOT_AVAILABLE', () => {
    let s = ok(reportIssue(createSeed(), 'GR-0001', 'pęknięty', ctx('u-member', 'op-1')));
    const issueId = openIssue(s, 'GR-0001')!.id;
    s = ok(archiveAsset(s, 'GR-0001', admin('op-2')));
    expect(asset(s).status).toBe('ARCHIVED');
    expect(s.issues[0]).toMatchObject({ status: 'RESOLVED', resolvedAt: '2026-01-01T10:00:00.000Z' });
    expect(s.events[1].payload).toEqual({ formerSlotId: 'A-2-1', resolvedIssueId: issueId });
    expect(resolveIssue(s, issueId, admin('op-3'))).toEqual({ ok: false, error: 'NOT_AVAILABLE' });
    expect(checkout(s, 'GR-0001', admin('op-4'))).toEqual({ ok: false, error: 'NOT_AVAILABLE' });
  });

  it('członek → NOT_ADMIN; ponowne wycofanie → NOT_AVAILABLE', () => {
    expect(archiveAsset(createSeed(), 'GR-0001', ctx('u-member', 'op-1'))).toEqual({ ok: false, error: 'NOT_ADMIN' });
    const s = ok(archiveAsset(createSeed(), 'GR-0001', admin('op-1')));
    expect(archiveAsset(s, 'GR-0001', admin('op-2'))).toEqual({ ok: false, error: 'NOT_AVAILABLE' });
  });

  it('nextAssetCode liczy też wycofany sprzęt', () => {
    const s = ok(archiveAsset(createSeed(), 'GR-0003', admin('op-1')));
    expect(nextAssetCode(s)).toBe('GR-0004');
  });
});

describe('rodzaj miejsca (SLOT_MOUNT_MISMATCH)', () => {
  /** Seed + a hanger F-H (slots H-1-1…H-1-6) on the back wall; GR-0009 is a light stand on H-1-1. */
  function withHanger(): GearState {
    const s = createSeed();
    const hanger: Fixture = { id: 'F-H', type: 'hanger', prefix: 'H', label: 'WIESZAK H', x: 1.25, z: -2.85, rotation: 0 };
    const stand = { id: 'GR-0009', assetCode: 'GR-0009', name: 'Manfrotto 1004', category: 'light_stand' as const, homeSlotId: 'H-1-1', lastSlotId: 'H-1-1', status: 'AVAILABLE' as const, version: 1 };
    return { ...s, fixtures: [...s.fixtures, hanger], slots: [...s.slots, ...slotsFor(hanger)], assets: [...s.assets, stand], nextFixturePrefix: 'I' };
  }

  it('createAsset: statyw na haczyk ok, na półkę → SLOT_MOUNT_MISMATCH; kamera na haczyk → SLOT_MOUNT_MISMATCH', () => {
    const s = withHanger();
    expect(ok(createAsset(s, { name: 'Statyw', category: 'light_stand', homeSlotId: 'H-1-2' }, admin('op-1'))).assets.at(-1)!.homeSlotId).toBe('H-1-2');
    expect(createAsset(s, { name: 'Statyw', category: 'light_stand', homeSlotId: 'A-3-1' }, admin('op-1'))).toEqual({ ok: false, error: 'SLOT_MOUNT_MISMATCH' });
    expect(createAsset(s, { name: 'Kamera', category: 'camera', homeSlotId: 'H-1-2' }, admin('op-1'))).toEqual({ ok: false, error: 'SLOT_MOUNT_MISMATCH' });
    expect(s).toEqual(withHanger());
  });

  it('createAsset: kolejność UNKNOWN_SLOT → SLOT_MOUNT_MISMATCH → SLOT_OCCUPIED', () => {
    const s = withHanger();
    expect(createAsset(s, { name: 'X', category: 'light_stand', homeSlotId: 'Z-9-9' }, admin('op-1'))).toEqual({ ok: false, error: 'UNKNOWN_SLOT' });
    // A-2-1 is occupied and a shelf: the mount check comes first.
    expect(createAsset(s, { name: 'X', category: 'light_stand', homeSlotId: 'A-2-1' }, admin('op-1'))).toEqual({ ok: false, error: 'SLOT_MOUNT_MISMATCH' });
    expect(createAsset(s, { name: 'X', category: 'light_stand', homeSlotId: 'H-1-1' }, admin('op-1'))).toEqual({ ok: false, error: 'SLOT_OCCUPIED' });
  });

  it('updateAsset: zmiana kategorii bez zmiany miejsca na niepasującą → SLOT_MOUNT_MISMATCH, stan bez zmian', () => {
    const s = withHanger();
    expect(updateAsset(s, 'GR-0001', { category: 'light_stand' }, admin('op-1'))).toEqual({ ok: false, error: 'SLOT_MOUNT_MISMATCH' });
    // The form always sends the (unchanged) home slot.
    expect(updateAsset(s, 'GR-0001', { category: 'light_stand', homeSlotId: 'A-2-1' }, admin('op-1'))).toEqual({ ok: false, error: 'SLOT_MOUNT_MISMATCH' });
    expect(updateAsset(s, 'GR-0009', { category: 'camera' }, admin('op-1'))).toEqual({ ok: false, error: 'SLOT_MOUNT_MISMATCH' });
    expect(s).toEqual(withHanger());
  });

  it('updateAsset: zmiana kategorii razem z przeniesieniem na pasujące wolne miejsce → ok', () => {
    const r = ok(updateAsset(withHanger(), 'GR-0001', { category: 'light_stand', homeSlotId: 'H-1-3' }, admin('op-1')));
    expect(asset(r)).toMatchObject({ category: 'light_stand', homeSlotId: 'H-1-3', lastSlotId: 'H-1-3' });
    const back = ok(updateAsset(withHanger(), 'GR-0009', { category: 'accessory', homeSlotId: 'A-3-1' }, admin('op-1')));
    expect(asset(back, 'GR-0009')).toMatchObject({ category: 'accessory', homeSlotId: 'A-3-1' });
  });

  it('updateAsset: zmiana miejsca sprawdza nową kategorię; kolejność UNKNOWN_SLOT → SLOT_MOUNT_MISMATCH → SLOT_OCCUPIED', () => {
    const s = withHanger();
    expect(updateAsset(s, 'GR-0001', { homeSlotId: 'H-1-2' }, admin('op-1'))).toEqual({ ok: false, error: 'SLOT_MOUNT_MISMATCH' });
    expect(updateAsset(s, 'GR-0001', { category: 'light_stand', homeSlotId: 'Z-9-9' }, admin('op-1'))).toEqual({ ok: false, error: 'UNKNOWN_SLOT' });
    expect(updateAsset(s, 'GR-0001', { category: 'light_stand', homeSlotId: 'A-2-2' }, admin('op-1'))).toEqual({ ok: false, error: 'SLOT_MOUNT_MISMATCH' });
    const second = ok(createAsset(s, { name: 'S2', category: 'light_stand', homeSlotId: 'H-1-2' }, admin('op-0')));
    expect(updateAsset(second, 'GR-0001', { category: 'light_stand', homeSlotId: 'H-1-2' }, admin('op-1'))).toEqual({ ok: false, error: 'SLOT_OCCUPIED' });
    expect(s).toEqual(withHanger());
  });

  it('updateAsset: zmiana kategorii w obrębie półki → ok', () => {
    expect(asset(ok(updateAsset(withHanger(), 'GR-0001', { category: 'accessory' }, admin('op-1')))).category).toBe('accessory');
  });
});
