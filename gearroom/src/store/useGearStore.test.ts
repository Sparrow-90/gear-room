import { createShelfSeed } from '../domain/seed';
import { beforeEach, describe, expect, it } from 'vitest';
import { slotsFor, snapCenter } from '../domain/fixtureTypes';
import { onWall } from '../domain/mounts';
import type { Fixture } from '../domain/types';
import { createSeed } from '../domain/seed';
import { draftIssues, errorMessage, layoutIssueMessage, useGearStore } from './useGearStore';

const first = () => useGearStore.getState().data.assets[0];

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState({ ...useGearStore.getInitialState(), data: createShelfSeed() });
});

describe('useGearStore', () => {
  it('checkoutAsset zwraca true i zmienia status', async () => {
    const id = first().id;
    expect(await useGearStore.getState().checkoutAsset(id)).toBe(true);
    expect(useGearStore.getState().data.assets.find((a) => a.id === id)?.status).toBe('CHECKED_OUT');
    expect(useGearStore.getState().lastError).toBeNull();
  });

  it('błąd reguły ustawia lastError', async () => {
    const id = first().id;
    expect(await useGearStore.getState().checkoutAsset(id)).toBe(true);
    expect(await useGearStore.getState().checkoutAsset(id)).toBe(false);
    expect(useGearStore.getState().lastError).toBe('NOT_AVAILABLE');
  });

  it('focusAsset zwiększa nonce przy kolejnym wywołaniu tego samego assetu', () => {
    const id = first().id;
    useGearStore.getState().focusAsset(id);
    const n1 = useGearStore.getState().focus!.nonce;
    useGearStore.getState().focusAsset(id);
    expect(useGearStore.getState().focus!.nonce).toBeGreaterThan(n1);
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id });
  });

  it('resetDemo przywraca seed', () => {
    const id = first().id;
    useGearStore.getState().checkoutAsset(id);
    useGearStore.getState().setCurrentUser('u-admin');
    useGearStore.getState().resetDemo();
    const s = useGearStore.getState();
    expect(s.data.loans).toHaveLength(0);
    expect(s.currentUserId).toBe('u-member');
    expect(s.view).toBe('explore');
    expect(s.selection).toBeNull();
    expect(s.focus).toBeNull();
  });

  it('uszkodzony localStorage → stan z seeda', async () => {
    localStorage.setItem('gearroom-poc', '{"state":{"data":{"assets":"x"}},"version":1}');
    await useGearStore.persist.rehydrate();
    expect(useGearStore.getState().data.assets.length).toBe(createSeed().assets.length);
  });
  it('migruje zapis v1 do v2 bez utraty wypożyczeń i zdarzeń', async () => {
    const slots = [1, 2, 3].flatMap((level) => [1, 2, 3].map((i) => (
      { id: `A-${level}-${i}`, fixtureId: 'F-A', label: `A·${level}·${i}`, level, slotIndex: i }
    )));
    const assets = [
      { id: 'GR-0001', assetCode: 'GR-0001', name: 'Sony FX3', category: 'camera', homeSlotId: 'A-2-1', lastSlotId: null, status: 'CHECKED_OUT', version: 2 },
      { id: 'GR-0002', assetCode: 'GR-0002', name: 'Sony FE 24-70 GM II', category: 'lens', homeSlotId: 'A-2-2', lastSlotId: 'A-2-2', status: 'AVAILABLE', version: 1 },
      { id: 'GR-0003', assetCode: 'GR-0003', name: 'Rode NTG5', category: 'microphone', homeSlotId: 'A-1-3', lastSlotId: 'A-1-3', status: 'AVAILABLE', version: 1 },
    ];
    const loan = { id: 'l-1', assetId: 'GR-0001', borrowerId: 'u-member', checkedOutAt: '2026-11-30T10:00:00.000Z' };
    const event = { id: 'e-1', assetId: 'GR-0001', actorId: 'u-member', action: 'CHECKOUT', occurredAt: '2026-11-30T10:00:00.000Z', operationId: 'op-1' };
    const v1 = {
      users: [{ id: 'u-admin', name: 'Ola', role: 'admin' }, { id: 'u-member', name: 'Kuba', role: 'member' }],
      fixtures: [{ id: 'F-A', type: 'shelf', label: 'REGAŁ A', x: -1, z: -2.6, rotation: 0, levels: 3, slotsPerLevel: 3 }],
      slots, assets, loans: [loan], issues: [], events: [event],
    };
    localStorage.setItem('gearroom-poc', JSON.stringify({ state: { data: v1, currentUserId: 'u-admin' }, version: 1 }));
    await useGearStore.persist.rehydrate();
    const s = useGearStore.getState();
    expect(s.currentUserId).toBe('u-admin');
    expect(s.data.loans).toEqual([loan]);
    expect(s.data.events).toEqual([event]);
    expect(s.data.assets).toEqual(assets);
    expect(s.data.slots).toEqual(slots);
    expect(s.data.fixtures).toEqual([{ id: 'F-A', type: 'shelf', prefix: 'A', label: 'REGAŁ A', x: -1, z: -2.75, rotation: 0 }]);
    expect(s.data.layoutVersion).toBe(1);
    expect(s.data.nextFixturePrefix).toBe('B');
  });

  it('zapis v2 wczytuje się bez zmian', async () => {
    const id = first().id;
    useGearStore.getState().checkoutAsset(id);
    const saved = useGearStore.getState().data;
    useGearStore.setState({ ...useGearStore.getInitialState(), data: createShelfSeed() });
    localStorage.setItem('gearroom-poc', JSON.stringify({ state: { data: saved, currentUserId: 'u-member' }, version: 2 }));
    await useGearStore.persist.rehydrate();
    expect(useGearStore.getState().data).toEqual(saved);
    expect(useGearStore.getState().data.loans).toHaveLength(1);
  });

  it('zapis v2 ze sprzętem wireless przechodzi walidację i nie wraca do seeda', async () => {
    const d = useGearStore.getState().data;
    const saved = { ...d, assets: [...d.assets, { id: 'GR-0099', assetCode: 'GR-0099', name: 'Rode Wireless GO', category: 'wireless' as const, homeSlotId: 'A-3-1', lastSlotId: 'A-3-1', status: 'AVAILABLE' as const, version: 1 }] };
    useGearStore.setState({ ...useGearStore.getInitialState(), data: createShelfSeed() });
    localStorage.setItem('gearroom-poc', JSON.stringify({ state: { data: saved, currentUserId: 'u-admin' }, version: 2 }));
    await useGearStore.persist.rehydrate();
    expect(useGearStore.getState().data).toEqual(saved);
    expect(useGearStore.getState().data.assets.at(-1)!.category).toBe('wireless');
  });

  it('seed półkowy (createShelfSeed) ma layoutVersion 1 i kolejny prefiks B', () => {
    const { data } = useGearStore.getState();
    expect(data.layoutVersion).toBe(1);
    expect(data.nextFixturePrefix).toBe('B');
    expect(data.fixtures[0]).toEqual({ id: 'F-A', type: 'shelf', prefix: 'A', label: 'REGAŁ A', x: -1, z: -2.75, rotation: 0 });
  });

  it('początkowe dane demo sklepu to createSeed(): box F-B, GR-0004 w B-1-1, prefiks C', () => {
    const { data } = useGearStore.getInitialState();
    expect(data).toEqual(createSeed());
    expect(data.fixtures.some((f) => f.id === 'F-B' && f.type === 'stand_box')).toBe(true);
    expect(data.assets.find((a) => a.id === 'GR-0004')?.homeSlotId).toBe('B-1-1');
    expect(data.nextFixturePrefix).toBe('C');
  });

  it('select i focusAsset czyszczą lastError z poprzedniej karty', () => {
    const id = first().id;
    useGearStore.getState().checkoutAsset(id);
    useGearStore.getState().checkoutAsset(id);
    expect(useGearStore.getState().lastError).toBe('NOT_AVAILABLE');
    useGearStore.getState().select({ kind: 'asset', id: 'GR-0002' });
    expect(useGearStore.getState().lastError).toBeNull();
    useGearStore.getState().checkoutAsset(id);
    useGearStore.getState().focusAsset('GR-0002');
    expect(useGearStore.getState().lastError).toBeNull();
  });
  it('returnAsset zwraca sprzęt i zamyka wypożyczenie', async () => {
    const id = first().id;
    expect(await useGearStore.getState().checkoutAsset(id)).toBe(true);
    expect(await useGearStore.getState().returnAsset(id, { condition: 'OK' })).toBe(true);
    const s = useGearStore.getState();
    expect(s.lastError).toBeNull();
    expect(s.data.assets.find((a) => a.id === id)?.status).toBe('AVAILABLE');
    expect(s.data.loans.filter((l) => l.assetId === id && !l.returnedAt)).toHaveLength(0);
    expect(s.data.events.at(-1)?.action).toBe('RETURN');
  });

  it('returnAsset bez wypożyczenia ustawia lastError', async () => {
    expect(await useGearStore.getState().returnAsset(first().id, { condition: 'OK' })).toBe(false);
    expect(useGearStore.getState().lastError).toBe('NO_ACTIVE_LOAN');
  });

  it('reportIssue otwiera zgłoszenie i oznacza sprzęt', async () => {
    const id = first().id;
    expect(await useGearStore.getState().reportIssue(id, '  Pęknięty obiektyw ')).toBe(true);
    const s = useGearStore.getState();
    expect(s.lastError).toBeNull();
    expect(s.data.assets.find((a) => a.id === id)?.status).toBe('NEEDS_ATTENTION');
    expect(s.data.issues.filter((i) => i.assetId === id && i.status === 'OPEN').map((i) => i.description)).toEqual(['Pęknięty obiektyw']);
    expect(await useGearStore.getState().reportIssue(id, 'Drugie')).toBe(false);
    expect(useGearStore.getState().lastError).toBe('ISSUE_ALREADY_OPEN');
  });

  it('resolveIssue: tylko admin zamyka zgłoszenie', async () => {
    const id = first().id;
    useGearStore.getState().reportIssue(id, 'Usterka');
    const issueId = useGearStore.getState().data.issues.find((i) => i.assetId === id)!.id;
    expect(await useGearStore.getState().resolveIssue(issueId)).toBe(false);
    expect(useGearStore.getState().lastError).toBe('NOT_ADMIN');
    useGearStore.getState().setCurrentUser('u-admin');
    expect(await useGearStore.getState().resolveIssue(issueId)).toBe(true);
    const s = useGearStore.getState();
    expect(s.lastError).toBeNull();
    expect(s.data.issues.find((i) => i.id === issueId)?.status).toBe('RESOLVED');
    expect(s.data.assets.find((a) => a.id === id)?.status).toBe('AVAILABLE');
  });

  it('powtórzony operationId liczy się jako sukces bez drugiego wypożyczenia', async () => {
    const id = first().id;
    expect(await useGearStore.getState().checkoutAsset(id, undefined, 'op-1')).toBe(true);
    expect(await useGearStore.getState().checkoutAsset(id, undefined, 'op-2')).toBe(false);
    expect(useGearStore.getState().lastError).toBe('NOT_AVAILABLE');
    const events = useGearStore.getState().data.events.length;
    expect(await useGearStore.getState().checkoutAsset(id, undefined, 'op-1')).toBe(true);
    const s = useGearStore.getState();
    expect(s.lastError).toBeNull();
    expect(s.data.loans.filter((l) => l.assetId === id)).toHaveLength(1);
    expect(s.data.events).toHaveLength(events);
  });
});

const st = () => useGearStore.getState();
const asAdminInBuild = () => {
  st().setCurrentUser('u-admin');
  st().enterBuild();
};

describe('tryb budowy', () => {
  it('enterBuild kopiuje moduły do draftu', () => {
    asAdminInBuild();
    const { build, data } = st();
    expect(build).toEqual({ draft: data.fixtures, selectedId: null, baseVersion: 1, dirty: false, saving: false, attempt: null });
    expect(build!.draft[0]).not.toBe(data.fixtures[0]);
  });

  it('build nie jest zapisywany w localStorage', () => {
    asAdminInBuild();
    st().addDraftFixture('case');
    const raw = localStorage.getItem('gearroom-poc') ?? '';
    expect(raw).not.toContain('"build"');
    expect(raw).not.toContain('F-B');
  });

  it('addDraftFixture wstawia szafę bez problemów i wybiera ją', () => {
    asAdminInBuild();
    expect(st().addDraftFixture('cabinet')).toBe(true);
    const b = st().build!;
    expect(b.draft).toHaveLength(2);
    expect(b.draft[1]).toEqual({ id: 'F-B', type: 'cabinet', prefix: 'B', label: 'Szafa B', x: -3.5, z: -2.75, rotation: 0 });
    expect(b.selectedId).toBe('F-B');
    expect(b.dirty).toBe(true);
    expect(draftIssues(st())).toEqual([]);
  });

  it('kolejne moduły dostają kolejne wolne prefiksy', () => {
    asAdminInBuild();
    st().addDraftFixture('case');
    st().addDraftFixture('table');
    st().removeDraftFixture('F-B');
    st().addDraftFixture('shelf');
    expect(st().build!.draft.map((f) => f.prefix)).toEqual(['A', 'C', 'B']);
    expect(st().build!.draft.map((f) => f.label)).toEqual(['REGAŁ A', 'Stół C', 'Regał B']);
    expect(draftIssues(st())).toEqual([]);
  });

  it('addDraftFixture zwraca false, gdy nie ma wolnego miejsca', () => {
    asAdminInBuild();
    let added = 0;
    while (st().addDraftFixture('table') && added < 100) added++;
    expect(added).toBeGreaterThan(0);
    expect(added).toBeLessThan(100);
    const before = st().build!.draft.length;
    expect(st().addDraftFixture('table')).toBe(false);
    expect(st().build!.draft).toHaveLength(before);
    expect(draftIssues(st())).toEqual([]);
  });

  it('moveDraftFixture na F-A daje OVERLAP', () => {
    asAdminInBuild();
    st().addDraftFixture('cabinet');
    st().moveDraftFixture('F-B', -1.1, -2.7);
    expect(st().build!.draft[1]).toMatchObject({ x: -1, z: -2.75 });
    expect(draftIssues(st())).toEqual([{ code: 'OVERLAP', fixtureIds: ['F-A', 'F-B'] }]);
  });

  it('rotateDraftFixture obraca o 90° i przyciąga do siatki', () => {
    asAdminInBuild();
    st().addDraftFixture('table');
    const t = st().build!.draft[1];
    st().rotateDraftFixture(t.id);
    const r = st().build!.draft[1];
    expect(r.rotation).toBe(90);
    expect({ x: r.x, z: r.z }).toEqual(snapCenter('table', 90, t.x, t.z));
    st().rotateDraftFixture(t.id);
    st().rotateDraftFixture(t.id);
    st().rotateDraftFixture(t.id);
    expect(st().build!.draft[1].rotation).toBe(0);
    expect(st().build!.draft[1]).toMatchObject({ type: 'table', prefix: t.prefix, id: t.id });
  });

  it('rename, select i remove działają na drafcie', () => {
    asAdminInBuild();
    st().selectDraftFixture('F-A');
    expect(st().build!.selectedId).toBe('F-A');
    expect(st().build!.dirty).toBe(false);
    st().renameDraftFixture('F-A', '  ');
    expect(draftIssues(st())).toEqual([{ code: 'EMPTY_NAME', fixtureId: 'F-A' }]);
    st().removeDraftFixture('F-A');
    expect(st().build!.selectedId).toBeNull();
    expect(draftIssues(st())).toEqual([{ code: 'REMOVED_WITH_ASSETS', fixtureId: 'F-A', assetIds: ['GR-0001', 'GR-0002', 'GR-0003'] }]);
  });

  it('exitBuild odrzuca draft i nie zmienia data.fixtures', () => {
    const before = structuredClone(st().data.fixtures);
    asAdminInBuild();
    st().addDraftFixture('cabinet');
    st().moveDraftFixture('F-A', 2, 1);
    st().renameDraftFixture('F-A', 'Inny');
    st().exitBuild();
    expect(st().build).toBeNull();
    expect(st().data.fixtures).toEqual(before);
  });

  it('saveBuild z problemami zwraca false i ustawia INVALID_LAYOUT', async () => {
    asAdminInBuild();
    st().addDraftFixture('cabinet');
    st().moveDraftFixture('F-B', -1, -2.75);
    expect(await st().saveBuild()).toBe(false);
    expect(st().lastError).toBe('INVALID_LAYOUT');
    expect(st().build).not.toBeNull();
    expect(st().data.layoutVersion).toBe(1);
  });

  it('poprawny saveBuild zapisuje moduł i wychodzi z trybu budowy', async () => {
    asAdminInBuild();
    st().addDraftFixture('cabinet');
    expect(await st().saveBuild()).toBe(true);
    const s = st();
    expect(s.build).toBeNull();
    expect(s.lastError).toBeNull();
    expect(s.data.fixtures.map((f) => f.id)).toEqual(['F-A', 'F-B']);
    expect(s.data.slots.some((sl) => sl.id === 'B-1-1')).toBe(true);
    expect(s.data.layoutVersion).toBe(2);
    expect(s.data.nextFixturePrefix).toBe('C');
  });

  it('saveBuild przy konflikcie wersji zostawia draft', async () => {
    asAdminInBuild();
    st().addDraftFixture('case');
    useGearStore.setState((s) => ({ build: { ...s.build!, baseVersion: 0 } }));
    expect(await st().saveBuild()).toBe(false);
    expect(st().lastError).toBe('LAYOUT_CONFLICT');
    expect(st().build!.draft).toHaveLength(2);
  });

  it('członek nie wchodzi w tryb budowy, a zmiana na członka z niego wychodzi', () => {
    st().enterBuild();
    expect(st().build).toBeNull();
    expect(st().lastError).toBe('NOT_ADMIN');
    asAdminInBuild();
    st().setCurrentUser('u-member');
    expect(st().build).toBeNull();
  });

  it('resetDemo czyści build', () => {
    asAdminInBuild();
    st().resetDemo();
    expect(st().build).toBeNull();
  });
});

describe('tryb budowy — tablica przy ścianie (P3c)', () => {
  const pegOf = () => st().build!.draft.find((f) => f.type === 'pegboard')!;

  it('addDraftFixture(pegboard) → na ścianie, bez problemów', () => {
    asAdminInBuild();
    expect(st().addDraftFixture('pegboard')).toBe(true);
    expect(pegOf()).toMatchObject({ prefix: 'B', label: 'Tablica B', rotation: 0, x: -3.4 });
    expect(onWall(pegOf())).toBe(true);
    expect(draftIssues(st())).toEqual([]);
  });

  it('regał upuszczony przy prawej ścianie ma rotation 270; ręczny obrót zostaje; wieszak jak dotąd', () => {
    asAdminInBuild();
    st().addDraftFixture('shelf');
    const shelf = () => st().build!.draft.find((f) => f.id === 'F-B')!;
    st().moveDraftFixture('F-B', 3.6, 0.2);
    expect(shelf().rotation).toBe(270);
    expect(shelf().x).toBeCloseTo(3.75);
    st().rotateDraftFixture('F-B');
    expect(shelf().rotation).toBe(0);
    st().moveDraftFixture('F-B', 0, 0);
    expect(shelf().rotation).toBe(0);
    st().moveDraftFixture('F-B', 0, -2.7);
    expect(shelf().rotation).toBe(0);
    st().moveDraftFixture('F-B', 0, 2.7);
    expect(shelf().rotation).toBe(180);
  });

  it('przeciągnięcie przyciąga do ściany, „obrót” przenosi na drugą ścianę', () => {
    asAdminInBuild();
    st().addDraftFixture('pegboard');
    st().moveDraftFixture('F-B', -3.6, 1.1);
    expect(pegOf().rotation).toBe(90);
    expect(onWall(pegOf())).toBe(true);
    st().rotateDraftFixture('F-B');
    expect(pegOf().rotation).toBe(180);
    expect(onWall(pegOf())).toBe(true);
    expect(draftIssues(st())).toEqual([]);
  });

  it('bez miejsca na ścianach → false', () => {
    asAdminInBuild();
    let added = 0;
    while (st().addDraftFixture('pegboard') && added < 100) added++;
    expect(added).toBeGreaterThan(0);
    expect(st().addDraftFixture('pegboard')).toBe(false);
  });
});

describe('tryb budowy — wieszak przy ścianie (P3b)', () => {
  const hangerOf = () => st().build!.draft.find((f) => f.type === 'hanger')!;

  it('nowy wieszak ląduje na ścianie widocznej w bieżącym widoku (ćwiartka 0: tylna, 2: przednia)', () => {
    asAdminInBuild();
    st().setShownQuarter(0);
    st().addDraftFixture('hanger');
    expect(hangerOf().rotation).toBe(0);
    st().exitBuild();
    asAdminInBuild();
    st().setShownQuarter(2);
    st().addDraftFixture('hanger');
    expect(hangerOf().rotation).toBe(180);
  });

  it('gdy widoczne ściany są pełne, nowy wieszak ląduje na pozostałych', () => {
    asAdminInBuild();
    st().setShownQuarter(2);
    // fill the front and right walls, then one more must go to back/left (rotation 0 or 90)
    let guard = 0;
    while (guard++ < 100) {
      st().addDraftFixture('hanger');
      const last = st().build!.draft.filter((f) => f.type === 'hanger').at(-1)!;
      if (last.rotation !== 180 && last.rotation !== 270) break;
    }
    const last = st().build!.draft.filter((f) => f.type === 'hanger').at(-1)!;
    expect([0, 90]).toContain(last.rotation);
    expect(guard).toBeGreaterThan(1);
  });

  it('addDraftFixture(hanger) → pierwsze wolne miejsce na tylnej ścianie, bez problemów', () => {
    asAdminInBuild();
    expect(st().addDraftFixture('hanger')).toBe(true);
    const h = hangerOf();
    expect(h).toMatchObject({ id: 'F-B', prefix: 'B', label: 'Wieszak B', rotation: 0, x: -3.25 });
    expect(h.z).toBeCloseTo(-2.85);
    expect(st().build!.selectedId).toBe('F-B');
    expect(draftIssues(st())).toEqual([]);
  });

  it('nieudany addDraftFixture zapamiętuje szkic jako noRoomDraft, nie brudząc go', () => {
    asAdminInBuild();
    while (st().addDraftFixture('table'));
    const b = st().build!;
    expect(b.noRoomDraft).toBe(b.draft);
    st().removeDraftFixture(b.draft.at(-1)!.id);
    expect(st().build!.noRoomDraft).not.toBe(st().build!.draft);
    st().exitBuild();
    asAdminInBuild();
    expect(st().build!.noRoomDraft ?? null).toBeNull();
  });

  it('nieudany addDraftFixture nie oznacza szkicu jako zmienionego i nie czyści problemów z serwera', () => {
    asAdminInBuild();
    const issues = [{ code: 'OVERLAP' }] as never;
    useGearStore.setState((s) => ({ build: { ...s.build!, draft: [...s.build!.draft] }, layoutIssues: issues }));
    // Fill the room without editDraft so the draft stays clean.
    let n = 0;
    while (st().addDraftFixture('table') && n++ < 100);
    useGearStore.setState((s) => ({ build: { ...s.build!, dirty: false }, layoutIssues: issues }));
    expect(st().addDraftFixture('table')).toBe(false);
    expect(st().build!.dirty).toBe(false);
    expect(st().layoutIssues).toBe(issues);
  });

  it('addDraftFixture(hanger) bez miejsca na ścianach → false (komunikat „Brak wolnego miejsca w pokoju”)', () => {
    asAdminInBuild();
    let added = 0;
    while (st().addDraftFixture('hanger') && added < 100) added++;
    expect(added).toBe(15);
    const before = st().build!.draft;
    expect(st().addDraftFixture('hanger')).toBe(false);
    expect(st().build!.draft).toBe(before);
    expect(draftIssues(st())).toEqual([]);
  });

  it('przeciągnięcie wieszaka gdziekolwiek → na ścianie, bez OUT_OF_ROOM i NOT_ON_WALL', () => {
    asAdminInBuild();
    st().addDraftFixture('hanger');
    for (const [x, z] of [[0, 0], [3.9, 2.9], [-4.4, 3.4], [2.6, -3.3], [-3.3, -0.2], [-4, -3]]) {
      st().moveDraftFixture('F-B', x, z);
      const h = hangerOf();
      expect(onWall(h)).toBe(true);
      const codes = draftIssues(st()).map((i) => i.code);
      expect(codes).not.toContain('OUT_OF_ROOM');
      expect(codes).not.toContain('NOT_ON_WALL');
    }
  });

  it('przeciągnięcie do lewej ściany ustawia obrót 90°, z powrotem do tylnej — 0°', () => {
    asAdminInBuild();
    st().addDraftFixture('hanger');
    st().moveDraftFixture('F-B', -3.6, 1.1);
    expect(hangerOf()).toMatchObject({ rotation: 90, z: 1.25 });
    expect(hangerOf().x).toBeCloseTo(-3.85);
    st().moveDraftFixture('F-B', 1.1, -2.4);
    expect(hangerOf()).toMatchObject({ rotation: 0, x: 1.25 });
    expect(hangerOf().z).toBeCloseTo(-2.85);
  });

  it('rotateDraftFixture przenosi wieszak na kolejną ścianę przy narożniku', () => {
    asAdminInBuild();
    st().addDraftFixture('hanger');
    st().moveDraftFixture('F-B', 2.3, -2.9);
    st().rotateDraftFixture('F-B');
    expect(hangerOf()).toMatchObject({ rotation: 90, z: -2.25 });
    expect(hangerOf().x).toBeCloseTo(-3.85);
    expect(onWall(hangerOf())).toBe(true);
    st().rotateDraftFixture('F-B');
    expect(hangerOf()).toMatchObject({ rotation: 180, x: -3.25, z: 2.85 });
    expect(onWall(hangerOf())).toBe(true);
    expect(draftIssues(st())).toEqual([]);
  });

  it('rotacja na zajęte miejsce i tak przenosi (jak obrót mebla podłogowego) → OVERLAP', () => {
    asAdminInBuild();
    st().addDraftFixture('hanger'); // F-B in the back-left corner
    st().addDraftFixture('hanger'); // F-C right of the seed shelf
    st().rotateDraftFixture('F-C');
    expect(st().build!.draft.find((f) => f.id === 'F-C')).toMatchObject({ rotation: 90, z: -2.25 });
    expect(draftIssues(st())).toEqual([{ code: 'OVERLAP', fixtureIds: ['F-B', 'F-C'] }]);
  });

  it('meble podłogowe bez zmian: przesunięcie i obrót tylko przyciągają do siatki', () => {
    asAdminInBuild();
    st().addDraftFixture('table');
    st().moveDraftFixture('F-B', 1.1, 1.2);
    expect(st().build!.draft[1]).toMatchObject({ rotation: 0, ...snapCenter('table', 0, 1.1, 1.2) });
    st().rotateDraftFixture('F-B');
    expect(st().build!.draft[1]).toMatchObject({ rotation: 90, ...snapCenter('table', 90, 1.25, 1) });
  });

  it('usunięcie wieszaka ze statywem → REMOVED_WITH_ASSETS przy zapisie', async () => {
    const hanger: Fixture = { id: 'F-H', type: 'hanger', prefix: 'H', label: 'WIESZAK H', x: 1.25, z: -2.85, rotation: 0 };
    useGearStore.setState((s) => ({
      data: {
        ...s.data,
        fixtures: [...s.data.fixtures, hanger],
        slots: [...s.data.slots, ...slotsFor(hanger)],
        assets: [...s.data.assets, {
          id: 'GR-STAND', assetCode: 'GR-STAND', name: 'Statyw', category: 'light_stand',
          homeSlotId: 'H-1-1', lastSlotId: 'H-1-1', status: 'AVAILABLE', version: 1,
        }],
        nextFixturePrefix: 'I',
      },
    }));
    asAdminInBuild();
    st().removeDraftFixture('F-H');
    expect(await st().saveBuild()).toBe(false);
    expect(st().lastError).toBe('INVALID_LAYOUT');
    expect(draftIssues(st())).toEqual([{ code: 'REMOVED_WITH_ASSETS', fixtureId: 'F-H', assetIds: ['GR-STAND'] }]);
    expect(st().data.fixtures.some((f) => f.id === 'F-H')).toBe(true);
  });
});

describe('tryb budowy — poprawki T5', () => {
  it('exitBuild czyści lastError', () => {
    asAdminInBuild();
    st().addDraftFixture('cabinet');
    st().moveDraftFixture('F-B', -1, -2.75);
    st().saveBuild();
    expect(st().lastError).toBe('INVALID_LAYOUT');
    st().exitBuild();
    expect(st().lastError).toBeNull();
  });

  it('udany saveBuild czyści lastError po wcześniejszym błędzie', async () => {
    asAdminInBuild();
    st().addDraftFixture('cabinet');
    st().moveDraftFixture('F-B', -1, -2.75);
    expect(await st().saveBuild()).toBe(false);
    st().moveDraftFixture('F-B', 2, 0);
    expect(await st().saveBuild()).toBe(true);
    expect(st().lastError).toBeNull();
  });

  it('saveBuild records the attempt and clears saving on failure', async () => {
    asAdminInBuild();
    st().addDraftFixture('cabinet');
    st().moveDraftFixture('F-B', -1, -2.75);
    const draft = st().build!.draft;
    expect(await st().saveBuild()).toBe(false);
    const b = st().build!;
    expect(b.attempt?.n).toBe(1);
    expect(b.attempt?.draft).toBe(b.draft);
    expect(b.draft).toBe(draft);
    expect(b.saving).toBe(false);
    expect(await st().saveBuild()).toBe(false);
    expect(st().build!.attempt?.n).toBe(2);
  });

  // Demo mode saves synchronously: the second call finds build === null, so this does not exercise the `saving`
  // guard (useGearStore.online.test.ts does, with an RPC in flight).
  it('two saveBuild calls in demo mode save the layout once', async () => {
    asAdminInBuild();
    st().addDraftFixture('cabinet');
    const first = st().saveBuild();
    const second = st().saveBuild();
    expect(await first).toBe(true);
    expect(await second).toBe(false);
    expect(st().data.layoutVersion).toBe(2);
    expect(st().data.events.filter((e) => e.action === 'LAYOUT_SAVED')).toHaveLength(1);
  });

  it('enterBuild zeruje saving i attempt', () => {
    asAdminInBuild();
    expect(st().build).toMatchObject({ saving: false, attempt: null });
  });

  it('enterBuild w trybie budowy nic nie robi', () => {
    asAdminInBuild();
    st().addDraftFixture('case');
    const build = st().build;
    st().enterBuild();
    expect(st().build).toBe(build);
  });

  it('edycje z nieznanym id nie oznaczają draftu jako zmienionego', () => {
    asAdminInBuild();
    st().moveDraftFixture('F-X', 1, 1);
    st().rotateDraftFixture('F-X');
    st().renameDraftFixture('F-X', 'X');
    st().removeDraftFixture('F-X');
    expect(st().build!.dirty).toBe(false);
  });

  it('przesunięcie na tę samą pozycję po przyciągnięciu nie oznacza zmian', () => {
    asAdminInBuild();
    const a = st().build!.draft[0];
    st().moveDraftFixture('F-A', a.x + 0.1, a.z - 0.1);
    expect(st().build!.dirty).toBe(false);
    expect(st().build!.draft[0]).toEqual(a);
  });
});

describe('snapCenter', () => {
  it('stół przy 0°: przesunięcie 0,25 na osi x', () => {
    expect(snapCenter('table', 0, 0.1, 0.1)).toEqual({ x: 0.25, z: 0 });
    expect(snapCenter('table', 0, 1.9, -1.4)).toEqual({ x: 1.75, z: -1.5 });
  });
  it('stół przy 90°: przesunięcie 0,25 na osi z', () => {
    expect(snapCenter('table', 90, 0.1, 0.1)).toEqual({ x: 0, z: 0.25 });
    expect(snapCenter('table', 270, -1.4, 1.9)).toEqual({ x: -1.5, z: 1.75 });
  });
});

describe('akcje katalogu', () => {
  const input = { name: 'Aputure 600d', category: 'light' as const, homeSlotId: 'A-3-1' };

  it('createAsset dodaje sprzęt jako admin', async () => {
    st().setCurrentUser('u-admin');
    expect(await st().createAsset(input)).toBe(true);
    expect(st().data.assets.at(-1)).toMatchObject({ assetCode: 'GR-0004', name: 'Aputure 600d', homeSlotId: 'A-3-1' });
    expect(st().lastError).toBeNull();
  });

  it('createAsset ustawia lastError przy błędzie', async () => {
    expect(await st().createAsset(input)).toBe(false);
    expect(st().lastError).toBe('NOT_ADMIN');
    st().setCurrentUser('u-admin');
    expect(await st().createAsset({ ...input, name: ' ' })).toBe(false);
    expect(st().lastError).toBe('EMPTY_NAME');
    expect(await st().createAsset({ ...input, homeSlotId: 'A-2-1' })).toBe(false);
    expect(st().lastError).toBe('SLOT_OCCUPIED');
  });

  it('updateAsset zmienia sprzęt i ustawia lastError przy błędzie', async () => {
    expect(await st().updateAsset('GR-0001', { name: 'X' })).toBe(false);
    expect(st().lastError).toBe('NOT_ADMIN');
    st().setCurrentUser('u-admin');
    expect(await st().updateAsset('GR-0001', { homeSlotId: 'A-2-2' })).toBe(false);
    expect(st().lastError).toBe('SLOT_OCCUPIED');
    expect(await st().updateAsset('nope', { name: 'X' })).toBe(false);
    expect(st().lastError).toBe('UNKNOWN_ASSET');
    expect(await st().updateAsset('GR-0001', { name: 'Sony FX3 #2' })).toBe(true);
    expect(st().lastError).toBeNull();
    expect(st().data.assets[0].name).toBe('Sony FX3 #2');
  });

  it('archiveAsset wycofuje sprzęt i ustawia lastError przy błędzie', async () => {
    expect(await st().archiveAsset('GR-0002')).toBe(false);
    expect(st().lastError).toBe('NOT_ADMIN');
    st().setCurrentUser('u-admin');
    st().checkoutAsset('GR-0001');
    expect(await st().archiveAsset('GR-0001')).toBe(false);
    expect(st().lastError).toBe('ACTIVE_LOAN');
    expect(await st().archiveAsset('GR-0002')).toBe(true);
    expect(st().data.assets[1].status).toBe('ARCHIVED');
  });
});

describe('layoutIssueMessage', () => {
  const data = () => st().data;
  const cabinet: Fixture = { id: 'F-B', type: 'cabinet', prefix: 'B', label: 'Szafa B', x: -1, z: -2.75, rotation: 0 };
  const table: Fixture = { id: 'F-C', type: 'table', prefix: 'C', label: 'Stół C', x: 5, z: 0, rotation: 0 };

  it('OVERLAP', () => {
    expect(layoutIssueMessage({ code: 'OVERLAP', fixtureIds: ['F-B', 'F-A'] }, data(), [...data().fixtures, cabinet]))
      .toBe('Szafa B nachodzi na REGAŁ A');
  });
  it('OUT_OF_ROOM', () => {
    expect(layoutIssueMessage({ code: 'OUT_OF_ROOM', fixtureId: 'F-C' }, data(), [table])).toBe('Stół C wychodzi poza pokój');
  });
  it('NOT_ON_WALL', () => {
    const peg: Fixture = { id: 'F-P', type: 'pegboard', prefix: 'P', label: 'Tablica A', x: 0.6, z: 0, rotation: 0 };
    expect(layoutIssueMessage({ code: 'NOT_ON_WALL', fixtureId: 'F-P' }, data(), [peg])).toBe('Tablica A musi wisieć na tylnej albo lewej ścianie.');
    expect(layoutIssueMessage({ code: 'NOT_ON_WALL', fixtureId: 'F-P' }, data(), [{ ...peg, label: ' ' }])).toBe('Tablica P musi wisieć na tylnej albo lewej ścianie.');
  });
  it('SLOT_MOUNT_MISMATCH ma polski komunikat', () => {
    expect(errorMessage.SLOT_MOUNT_MISMATCH).toBe('Ten sprzęt nie pasuje do tego miejsca.');
  });
  it('EMPTY_NAME używa typu i litery', () => {
    expect(layoutIssueMessage({ code: 'EMPTY_NAME', fixtureId: 'F-B' }, data(), [{ ...cabinet, label: ' ' }]))
      .toBe('Szafa B nie ma nazwy');
  });
  it('DUPLICATE_NAME', () => {
    const twin = { ...table, label: 'szafa b ' };
    expect(layoutIssueMessage({ code: 'DUPLICATE_NAME', fixtureIds: ['F-B', 'F-C'] }, data(), [cabinet, twin]))
      .toBe('Nazwa „Szafa B” powtarza się 2 razy');
  });
  it('REMOVED_WITH_ASSETS podaje nazwy sprzętu (także dla id uuid)', () => {
    st().setCurrentUser('u-admin');
    st().createAsset({ name: 'Aputure 600d', category: 'light', homeSlotId: 'A-3-1' });
    const created = st().data.assets.at(-1)!;
    expect(created.id).not.toBe(created.assetCode);
    const issue = { code: 'REMOVED_WITH_ASSETS' as const, fixtureId: 'F-A', assetIds: ['GR-0001', 'GR-0002', 'GR-0003', created.id] };
    expect(layoutIssueMessage(issue, data(), []))
      .toBe('Nie można usunąć REGAŁ A — najpierw przenieś 4 urządzenia: Sony FX3, Sony FE 24-70 GM II, Rode NTG5, Aputure 600d');
  });
  it.each([
    [1, 'najpierw przenieś 1 urządzenie'],
    [3, 'najpierw przenieś 3 urządzenia'],
    [5, 'najpierw przenieś 5 urządzeń'],
    [12, 'najpierw przenieś 12 urządzeń'],
    [22, 'najpierw przenieś 22 urządzenia'],
    [25, 'najpierw przenieś 25 urządzeń'],
  ])('REMOVED_WITH_ASSETS odmienia liczbę: %i', (n, phrase) => {
    const assetIds = Array.from({ length: n }, (_, i) => `X${i}`);
    expect(layoutIssueMessage({ code: 'REMOVED_WITH_ASSETS', fixtureId: 'F-A', assetIds }, data(), []))
      .toBe(`Nie można usunąć REGAŁ A — ${phrase}: ${assetIds.join(', ')}`);
  });
  it('REMOVED_WITH_ASSETS nie zależy od rodzaju gramatycznego modułu (Szafa)', () => {
    const cabinet: Fixture = { id: 'F-B', type: 'cabinet', prefix: 'B', label: 'Szafa B', x: 2.5, z: -2.75, rotation: 0 };
    expect(layoutIssueMessage({ code: 'REMOVED_WITH_ASSETS', fixtureId: 'F-B', assetIds: ['GR-0001'] }, data(), [cabinet]))
      .toBe('Nie można usunąć Szafa B — najpierw przenieś 1 urządzenie: Sony FX3');
  });
});

describe('wczytywanie zapisu — walidacja elementów', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test fixtures mutate arbitrary JSON
  type Mut = (d: Record<string, any>) => void;
  /** Seed data with one element made invalid; each variant passes the old collection-level check. */
  const corrupt = (mut: Mut) => {
    const d = JSON.parse(JSON.stringify(createSeed()));
    mut(d);
    return d;
  };
  const variants: [string, Mut][] = [
    ['moduł nieznanego typu', (d) => { d.fixtures[0].type = 'sofa'; }],
    ['moduł z obrotem 45°', (d) => { d.fixtures[0].rotation = 45; }],
    ['moduł z x = null', (d) => { d.fixtures[0].x = null; }],
    ['moduł z z jako napisem', (d) => { d.fixtures[0].z = '1'; }],
    ['moduł z prefiksem „a”', (d) => { d.fixtures[0].prefix = 'a'; }],
    ['moduł z etykietą-liczbą', (d) => { d.fixtures[0].label = 5; }],
    ['null zamiast modułu', (d) => { d.fixtures.push(null); }],
    ['sprzęt z nieznanym statusem', (d) => { d.assets[0].status = 'LOST'; }],
    ['sprzęt z nieznaną kategorią', (d) => { d.assets[0].category = 'drone'; }],
    ['sprzęt z nazwą-liczbą', (d) => { d.assets[0].name = 5; }],
    ['sprzęt bez kodu', (d) => { delete d.assets[0].assetCode; }],
    ['sprzęt z homeSlotId-liczbą', (d) => { d.assets[0].homeSlotId = 5; }],
    ['zdarzenie bez occurredAt', (d) => { d.events.push({ id: 'e', actorId: 'u-admin', action: 'CHECKOUT', operationId: 'o' }); }],
    ['użytkownik z rolą „owner”', (d) => { d.users[0].role = 'owner'; }],
    ['null zamiast wypożyczenia', (d) => { d.loans.push(null); }],
  ];

  it.each(variants)('zapis v2: %s → seed', async (_name, mut) => {
    localStorage.setItem('gearroom-poc', JSON.stringify({ state: { data: corrupt(mut), currentUserId: 'u-admin' }, version: 2 }));
    await useGearStore.persist.rehydrate();
    expect(useGearStore.getState().data).toEqual(createSeed());
    expect(useGearStore.getState().currentUserId).toBe('u-member');
  });

  it('zapis v1 z uszkodzonym sprzętem (ścieżka migracji) → seed', async () => {
    const d = corrupt((x) => { x.assets[0].category = 'drone'; });
    const v1 = { ...d, fixtures: [{ id: 'F-A', label: 'REGAŁ A', x: -1, z: -2.6, rotation: 0, levels: 3, slotsPerLevel: 3 }] };
    delete v1.layoutVersion;
    delete v1.nextFixturePrefix;
    localStorage.setItem('gearroom-poc', JSON.stringify({ state: { data: v1, currentUserId: 'u-admin' }, version: 1 }));
    await useGearStore.persist.rehydrate();
    expect(useGearStore.getState().data).toEqual(createSeed());
  });

  it('zapis v1 z modułem bez `type` migruje jako regał', async () => {
    const d = corrupt(() => {});
    const v1 = { ...d, fixtures: [{ id: 'F-A', label: 'REGAŁ A', x: -1, z: -2.6, rotation: 0, levels: 3, slotsPerLevel: 3 }] };
    delete v1.layoutVersion;
    delete v1.nextFixturePrefix;
    localStorage.setItem('gearroom-poc', JSON.stringify({ state: { data: v1, currentUserId: 'u-admin' }, version: 1 }));
    await useGearStore.persist.rehydrate();
    const s = useGearStore.getState();
    expect(s.currentUserId).toBe('u-admin');
    expect(s.data.fixtures).toEqual([{ id: 'F-A', type: 'shelf', prefix: 'A', label: 'REGAŁ A', x: -1, z: -2.75, rotation: 0 }]);
    expect(s.data.assets).toEqual(d.assets);
  });
});

describe('saveBuild a wybór', () => {
  it('czyści wybór usuniętego modułu', async () => {
    asAdminInBuild();
    st().addDraftFixture('cabinet');
    expect(await st().saveBuild()).toBe(true);
    st().select({ kind: 'fixture', id: 'F-B' });
    st().enterBuild();
    st().removeDraftFixture('F-B');
    expect(await st().saveBuild()).toBe(true);
    expect(st().selection).toBeNull();
  });

  it('czyści wybór slotu usuniętego modułu', async () => {
    asAdminInBuild();
    st().addDraftFixture('cabinet');
    expect(await st().saveBuild()).toBe(true);
    st().select({ kind: 'slot', id: 'B-1-1' });
    st().enterBuild();
    st().removeDraftFixture('F-B');
    expect(await st().saveBuild()).toBe(true);
    expect(st().selection).toBeNull();
  });

  it('zostawia wybór, który przetrwał zapis', async () => {
    asAdminInBuild();
    st().addDraftFixture('cabinet');
    expect(await st().saveBuild()).toBe(true);
    st().select({ kind: 'slot', id: 'A-1-1' });
    st().enterBuild();
    st().removeDraftFixture('F-B');
    expect(await st().saveBuild()).toBe(true);
    expect(st().selection).toEqual({ kind: 'slot', id: 'A-1-1' });
  });

  it('checkoutAsset z notatką i setLoanNote (demo)', async () => {
    const id = first().id;
    expect(await useGearStore.getState().checkoutAsset(id, { note: ' dla Piotrka ' })).toBe(true);
    expect(useGearStore.getState().data.loans[0].note).toBe('dla Piotrka');
    expect(await useGearStore.getState().setLoanNote(id, 'inna')).toBe(true);
    expect(useGearStore.getState().data.loans[0].note).toBe('inna');
    expect(await useGearStore.getState().setLoanNote(id, '')).toBe(true);
    expect(useGearStore.getState().data.loans[0].note).toBeUndefined();
    expect(await useGearStore.getState().setLoanNote(id, 'x'.repeat(201))).toBe(false);
    expect(useGearStore.getState().lastError).toBe('INVALID_INPUT');
  });
});

describe('setPosition (demo)', () => {
  const me = () => {
    const s = useGearStore.getState();
    return s.data.users.find((u) => u.id === s.currentUserId)!;
  };
  it('trims, stores and clears the own position locally', async () => {
    expect(await useGearStore.getState().setPosition('  Operator kamery  ')).toBe(true);
    expect(me().position).toBe('Operator kamery');
    expect(await useGearStore.getState().setPosition('   ')).toBe(true);
    expect(me()).not.toHaveProperty('position');
  });
  it('accepts 40 and refuses 41 code points with INVALID_INPUT', async () => {
    expect(await useGearStore.getState().setPosition('ż'.repeat(40))).toBe(true);
    expect(await useGearStore.getState().setPosition('😀'.repeat(41))).toBe(false);
    expect(useGearStore.getState().lastError).toBe('INVALID_INPUT');
    expect(me().position).toBe('ż'.repeat(40));
  });
  it('touches only the current user', async () => {
    const before = useGearStore.getState().data.users.filter((u) => u.id !== useGearStore.getState().currentUserId);
    await useGearStore.getState().setPosition('X');
    const after = useGearStore.getState().data.users.filter((u) => u.id !== useGearStore.getState().currentUserId);
    expect(after).toEqual(before);
  });
});
