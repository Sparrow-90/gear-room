import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { checkout, reportIssue, resolveIssue, returnAsset } from '../domain/rules';
import {
  archiveAsset as archiveAssetRule,
  createAsset as createAssetRule,
  updateAsset as updateAssetRule,
  type AssetPatch,
  type NewAsset,
} from '../domain/catalog';
import { comparePrefix, FIXTURE_TYPES, footprint, GRID, nextPrefix, snapCenter, snapToGrid } from '../domain/fixtureTypes';
import { saveLayout, validateLayout, type LayoutIssue } from '../domain/layout';
import { ROOM } from '../domain/room';
import { isAdmin } from '../domain/ruleHelpers';
import { CATEGORIES } from '../domain/categories';
import { createSeed } from '../domain/seed';
import { uuid } from '../lib/uuid';
import type { Fixture, FixtureType, GearState, OpContext, ReturnCondition, RuleError, RuleResult, Slot } from '../domain/types';

export type View = 'explore' | 'list' | 'activity';
export type Selection =
  | { kind: 'asset'; id: string }
  | { kind: 'fixture'; id: string }
  | { kind: 'slot'; id: string }
  | null;

/** Build-mode draft (not persisted). `baseVersion` is `data.layoutVersion` at entry; `dirty` once the draft changed. */
export interface BuildState { draft: Fixture[]; selectedId: string | null; baseVersion: number; dirty: boolean }

export interface GearStore {
  data: GearState;
  currentUserId: string;
  view: View;
  selection: Selection;
  focus: { assetId: string; nonce: number } | null;
  lastError: RuleError | null;
  build: BuildState | null;
  checkoutAsset(assetId: string, operationId?: string): boolean;
  returnAsset(
    assetId: string,
    opts: { condition: ReturnCondition; note?: string; slotId?: string },
    operationId?: string,
  ): boolean;
  reportIssue(assetId: string, description: string, operationId?: string): boolean;
  resolveIssue(issueId: string, operationId?: string): boolean;
  select(sel: Selection): void;
  setView(v: View): void;
  setCurrentUser(id: string): void;
  focusAsset(assetId: string): void;
  clearError(): void;
  resetDemo(): void;
  enterBuild(): void;
  exitBuild(): void;
  addDraftFixture(type: FixtureType): boolean;
  moveDraftFixture(id: string, x: number, z: number): void;
  rotateDraftFixture(id: string): void;
  renameDraftFixture(id: string, label: string): void;
  removeDraftFixture(id: string): void;
  selectDraftFixture(id: string | null): void;
  saveBuild(operationId?: string): boolean;
  createAsset(input: NewAsset, operationId?: string): boolean;
  updateAsset(assetId: string, patch: AssetPatch, operationId?: string): boolean;
  archiveAsset(assetId: string, operationId?: string): boolean;
}

/** Layout problems of the current draft; empty outside build mode. */
export function draftIssues(s: GearStore): LayoutIssue[] {
  return s.build ? validateLayout(s.build.draft, s.data) : [];
}

/** „1 urządzenie” / „3 urządzenia” / „5 urządzeń” (Polish plural; 12–14 take the many form). */
function devices(n: number): string {
  if (n === 1) return '1 urządzenie';
  const few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
  return few ? `${n} urządzenia` : `${n} urządzeń`;
}

/**
 * Polish copy of a layout issue. Fixture labels are looked up in `draft` first (new fixtures live only there), then
 * in `data.fixtures` (removed ones live only there); an empty label falls back to „<Typ> <litera>”.
 */
export function layoutIssueMessage(issue: LayoutIssue, data: GearState, draft: Fixture[] = []): string {
  const fixture = (id: string) => draft.find((f) => f.id === id) ?? data.fixtures.find((f) => f.id === id);
  const name = (id: string) => {
    const f = fixture(id);
    if (!f) return id;
    return f.label.trim() || `${FIXTURE_TYPES[f.type].label} ${f.prefix}`;
  };
  switch (issue.code) {
    case 'OVERLAP':
      return `${name(issue.fixtureIds[0])} nachodzi na ${name(issue.fixtureIds[1])}`;
    case 'OUT_OF_ROOM':
      return `${name(issue.fixtureId)} wychodzi poza pokój`;
    case 'EMPTY_NAME':
      return `${name(issue.fixtureId)} nie ma nazwy`;
    case 'DUPLICATE_NAME':
      return `Nazwa „${name(issue.fixtureIds[0])}” powtarza się ${issue.fixtureIds.length} razy`;
    case 'REMOVED_WITH_ASSETS': {
      const assets = issue.assetIds.map((id) => {
        const a = data.assets.find((x) => x.id === id);
        return a?.name || a?.assetCode || id;
      });
      return `Nie można usunąć ${name(issue.fixtureId)} — najpierw przenieś ${devices(assets.length)}: ${assets.join(', ')}`;
    }
  }
}

/** Next provisional prefix for a new draft fixture: from `nextFixturePrefix` up, skipping ones already in the draft. */
function draftPrefix(draft: Fixture[], from: string): string {
  const used = new Set(draft.map((f) => f.prefix));
  let p = from;
  while (used.has(p)) p = nextPrefix(p);
  return p;
}

/** First free grid position (back wall first, then left to right) for `type` at rotation 0, or null. */
function freeSpot(draft: Fixture[], type: FixtureType): { x: number; z: number } | null {
  const { width, depth } = FIXTURE_TYPES[type];
  const rects = draft.map(footprint);
  const cols = Math.floor((ROOM.width - width) / GRID);
  const rows = Math.floor((ROOM.depth - depth) / GRID);
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const minX = -ROOM.width / 2 + i * GRID;
      const minZ = -ROOM.depth / 2 + j * GRID;
      const maxX = minX + width;
      const maxZ = minZ + depth;
      const hit = rects.some((r) => minX < r.maxX && r.minX < maxX && minZ < r.maxZ && r.minZ < maxZ);
      if (!hit) return { x: minX + width / 2, z: minZ + depth / 2 };
    }
  }
  return null;
}

export const errorMessage: Record<RuleError, string> = {
  UNKNOWN_ASSET: 'Nie znaleziono takiego sprzętu.',
  UNKNOWN_ISSUE: 'Nie znaleziono otwartego zgłoszenia.',
  NOT_AVAILABLE: 'Ten sprzęt nie jest teraz dostępny.',
  OPEN_ISSUE: 'Sprzęt ma otwarte zgłoszenie usterki.',
  NO_ACTIVE_LOAN: 'Ten sprzęt nie jest aktualnie wypożyczony.',
  NOT_BORROWER: 'Tylko osoba wypożyczająca lub administrator może go zwrócić.',
  NOT_ADMIN: 'Ta czynność wymaga uprawnień administratora.',
  ACTIVE_LOAN: 'Sprzęt jest wypożyczony. Najpierw przyjmij zwrot.',
  SLOT_CHANGE_REQUIRES_ADMIN: 'Zmiana miejsca na półce wymaga administratora.',
  ISSUE_ALREADY_OPEN: 'Dla tego sprzętu jest już otwarte zgłoszenie.',
  LAYOUT_CONFLICT: 'Układ zmienił się w międzyczasie. Wyjdź z trybu budowy i wejdź ponownie.',
  INVALID_LAYOUT: 'Układ ma błędy. Popraw je przed zapisem.',
  EMPTY_NAME: 'Nazwa nie może być pusta.',
  UNKNOWN_SLOT: 'Nie znaleziono takiego miejsca.',
  SLOT_OCCUPIED: 'To miejsce jest już zajęte.',
  INVALID_INPUT: 'Nieprawidłowe dane.',
};

const USER_DEFAULT = 'u-member';

const hasCollections = (x: Partial<GearState> | null | undefined): boolean =>
  !!x && typeof x === 'object' && Array.isArray(x.assets) && Array.isArray(x.users)
    && Array.isArray(x.slots) && Array.isArray(x.fixtures) && Array.isArray(x.loans)
    && Array.isArray(x.issues) && Array.isArray(x.events);

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object';
const ROTATIONS: unknown[] = [0, 90, 180, 270];
const STATUSES: unknown[] = ['AVAILABLE', 'CHECKED_OUT', 'NEEDS_ATTENTION', 'ARCHIVED'];
const isCategory = (c: unknown) => CATEGORIES.some((x) => x.value === c);

const validFixture = (f: unknown) => isRec(f) && typeof f.id === 'string'
  && typeof f.type === 'string' && Object.hasOwn(FIXTURE_TYPES, f.type) && ROTATIONS.includes(f.rotation)
  && typeof f.x === 'number' && Number.isFinite(f.x) && typeof f.z === 'number' && Number.isFinite(f.z)
  && typeof f.prefix === 'string' && /^[A-Z]+$/.test(f.prefix) && typeof f.label === 'string';
const validAsset = (a: unknown) => isRec(a) && STATUSES.includes(a.status) && isCategory(a.category)
  && typeof a.name === 'string' && typeof a.assetCode === 'string'
  && (a.homeSlotId === null || typeof a.homeSlotId === 'string');
const validEvent = (e: unknown) => isRec(e) && typeof e.occurredAt === 'string';
const validUser = (u: unknown) => isRec(u) && (u.role === 'admin' || u.role === 'member');

/**
 * Persisted data the UI can render without throwing: every collection present and every element of the right shape
 * (fixtures, assets, events and users checked field by field; other elements must at least be objects).
 */
const isValidData = (d: unknown): d is GearState => {
  const x = d as Partial<GearState> | null | undefined;
  if (!hasCollections(x) || typeof x!.layoutVersion !== 'number' || typeof x!.nextFixturePrefix !== 'string') return false;
  const g = x as GearState;
  return g.fixtures.every(validFixture) && g.assets.every(validAsset) && g.events.every(validEvent)
    && g.users.every(validUser) && g.slots.every(isRec) && g.loans.every(isRec) && g.issues.every(isRec);
};

type FixtureV1 = Omit<Fixture, 'prefix'> & { prefix?: string; levels?: number; slotsPerLevel?: number };

/**
 * Persist v1 → v2: fixtures gain `type` and a stored `prefix` (taken from their slot ids), lose
 * `levels` / `slotsPerLevel` (derived from the type now) and are snapped to the 0.5 m grid. Slots,
 * assets, loans, issues and events are kept as they are. Returns null for a shape that is not v1 data.
 */
export function migrateV1Data(d: unknown): GearState | null {
  const x = d as Partial<GearState> | null | undefined;
  if (!hasCollections(x)) return null;
  const v1 = x as Omit<GearState, 'fixtures' | 'layoutVersion' | 'nextFixturePrefix'> & { fixtures: FixtureV1[] };
  const placeable = (f: FixtureV1) => !!f && typeof f === 'object' && typeof f.x === 'number' && typeof f.z === 'number'
    && [0, 90, 180, 270].includes(f.rotation) && (f.type === undefined || Object.hasOwn(FIXTURE_TYPES, f.type));
  if (!v1.fixtures.every(placeable)) return null;
  const prefixOf = (f: FixtureV1, slots: Slot[]) =>
    f.prefix ?? slots.find((sl) => sl.fixtureId === f.id)?.id.split('-')[0] ?? f.id.replace(/^F-/, '');
  const fixtures: Fixture[] = v1.fixtures.map((f) => {
    const placed = { type: f.type ?? 'shelf', x: f.x, z: f.z, rotation: f.rotation };
    return { id: f.id, type: placed.type, prefix: prefixOf(f, v1.slots), label: f.label, ...snapToGrid(placed), rotation: f.rotation };
  });
  const highest = fixtures.map((f) => f.prefix).sort(comparePrefix).at(-1);
  return {
    ...v1,
    fixtures,
    layoutVersion: 1,
    nextFixturePrefix: highest ? nextPrefix(highest) : 'A',
  };
}

export const useGearStore = create<GearStore>()(
  persist(
    (set, get) => {
      const run = (op: (ctx: OpContext, data: GearState) => RuleResult, operationId?: string): boolean => {
        const { data, currentUserId } = get();
        const ctx: OpContext = {
          actorId: currentUserId,
          now: new Date().toISOString(),
          operationId: operationId ?? uuid(),
          newId: uuid,
        };
        const res = op(ctx, data);
        if (res.ok) {
          set({ data: res.state, lastError: null });
          return true;
        }
        set({ lastError: res.error });
        return false;
      };

      /** Applies `fn` to the draft and marks it dirty; no-op outside build mode or when `fn` returns null. */
      const editDraft = (fn: (b: BuildState) => Partial<BuildState> | null) =>
        set((s) => {
          const patch = s.build && fn(s.build);
          return s.build && patch ? { build: { ...s.build, ...patch, dirty: true } } : {};
        });
      /** Replaces fixture `id`; an unknown id, or `fn` returning an equal fixture, changes nothing. */
      const mapFixture = (id: string, fn: (f: Fixture) => Fixture) =>
        editDraft((b) => {
          const old = b.draft.find((f) => f.id === id);
          if (!old) return null;
          const next = fn(old);
          const same = (Object.keys(next) as (keyof Fixture)[]).every((k) => next[k] === old[k]);
          return same ? null : { draft: b.draft.map((f) => (f === old ? next : f)) };
        });
      const isAdminUser = () => {
        const { data, currentUserId } = get();
        return isAdmin(data, currentUserId);
      };

      return {
        data: createSeed(),
        currentUserId: USER_DEFAULT,
        view: 'explore',
        selection: null,
        focus: null,
        lastError: null,
        build: null,
        checkoutAsset: (assetId, operationId) => run((ctx, d) => checkout(d, assetId, ctx), operationId),
        returnAsset: (assetId, opts, operationId) => run((ctx, d) => returnAsset(d, assetId, opts, ctx), operationId),
        reportIssue: (assetId, description, operationId) =>
          run((ctx, d) => reportIssue(d, assetId, description, ctx), operationId),
        resolveIssue: (issueId, operationId) => run((ctx, d) => resolveIssue(d, issueId, ctx), operationId),
        // A rule error belongs to the card it happened on; drop it when the selection changes.
        select: (selection) => set({ selection, lastError: null }),
        setView: (view) => set({ view }),
        // Build mode is admin-only: switching to a member drops the draft.
        setCurrentUser: (currentUserId) => {
          set({ currentUserId });
          if (!isAdminUser()) set({ build: null });
        },
        focusAsset: (assetId) =>
          set((s) => ({
            selection: { kind: 'asset', id: assetId },
            lastError: null,
            focus: { assetId, nonce: (s.focus?.nonce ?? 0) + 1 },
          })),
        clearError: () => set({ lastError: null }),
        resetDemo: () =>
          set({
            data: createSeed(),
            currentUserId: USER_DEFAULT,
            selection: null,
            focus: null,
            lastError: null,
            view: 'explore',
            build: null,
          }),
        enterBuild: () => {
          if (get().build) return;
          if (!isAdminUser()) {
            set({ lastError: 'NOT_ADMIN' });
            return;
          }
          const { data } = get();
          set({
            build: { draft: data.fixtures.map((f) => ({ ...f })), selectedId: null, baseVersion: data.layoutVersion, dirty: false },
            lastError: null,
          });
        },
        exitBuild: () => set({ build: null, lastError: null }),
        addDraftFixture: (type) => {
          const { build, data } = get();
          if (!build) return false;
          const spot = freeSpot(build.draft, type);
          if (!spot) return false;
          const prefix = draftPrefix(build.draft, data.nextFixturePrefix);
          const fixture: Fixture = {
            id: `F-${prefix}`, type, prefix, label: `${FIXTURE_TYPES[type].label} ${prefix}`, ...spot, rotation: 0,
          };
          editDraft((b) => ({ draft: [...b.draft, fixture], selectedId: fixture.id }));
          return true;
        },
        moveDraftFixture: (id, x, z) => mapFixture(id, (f) => ({ ...f, ...snapCenter(f.type, f.rotation, x, z) })),
        rotateDraftFixture: (id) =>
          mapFixture(id, (f) => {
            const rotation = ((f.rotation + 90) % 360) as Fixture['rotation'];
            return { ...f, rotation, ...snapCenter(f.type, rotation, f.x, f.z) };
          }),
        renameDraftFixture: (id, label) => mapFixture(id, (f) => ({ ...f, label })),
        removeDraftFixture: (id) =>
          editDraft((b) =>
            b.draft.some((f) => f.id === id)
              ? { draft: b.draft.filter((f) => f.id !== id), selectedId: b.selectedId === id ? null : b.selectedId }
              : null),
        selectDraftFixture: (selectedId) => set((s) => (s.build ? { build: { ...s.build, selectedId } } : {})),
        saveBuild: (operationId) => {
          const { build } = get();
          if (!build) return false;
          const ok = run((ctx, d) => saveLayout(d, build.draft, build.baseVersion, ctx), operationId);
          if (!ok) return false;
          // A selection on a fixture or slot the save removed would point at nothing.
          const { selection, data } = get();
          const gone = (selection?.kind === 'fixture' && !data.fixtures.some((f) => f.id === selection.id))
            || (selection?.kind === 'slot' && !data.slots.some((sl) => sl.id === selection.id));
          set({ build: null, lastError: null, ...(gone ? { selection: null } : {}) });
          return true;
        },
        createAsset: (input, operationId) => run((ctx, d) => createAssetRule(d, input, ctx), operationId),
        updateAsset: (assetId, patch, operationId) => run((ctx, d) => updateAssetRule(d, assetId, patch, ctx), operationId),
        archiveAsset: (assetId, operationId) => run((ctx, d) => archiveAssetRule(d, assetId, ctx), operationId),
      };
    },
    {
      name: 'gearroom-poc',
      version: 2,
      partialize: (s) => ({ data: s.data, currentUserId: s.currentUserId }),
      migrate: (persisted, version) => {
        const p = persisted as { data?: unknown; currentUserId?: unknown } | null;
        const data = version < 2 ? migrateV1Data(p?.data) : p?.data;
        return isValidData(data)
          ? { data, currentUserId: typeof p?.currentUserId === 'string' ? p.currentUserId : USER_DEFAULT }
          : { data: createSeed(), currentUserId: USER_DEFAULT };
      },
      merge: (persisted, current) => {
        const p = persisted as { data?: unknown; currentUserId?: unknown } | null;
        if (!isValidData(p?.data)) return { ...current, data: createSeed(), currentUserId: USER_DEFAULT };
        const known = p.data.users.some((u) => u.id === p.currentUserId);
        return { ...current, data: p.data, currentUserId: known ? (p.currentUserId as string) : USER_DEFAULT };
      },
    },
  ),
);
