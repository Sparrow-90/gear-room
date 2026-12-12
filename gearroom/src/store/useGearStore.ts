import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { normalizeNote } from '../domain/loanNote';
import { POSITION_MAX, normalizePosition, positionLength } from '../domain/position';
import { checkout, reportIssue, resolveIssue, returnAsset, setLoanNote } from '../domain/rules';
import {
  archiveAsset as archiveAssetRule,
  createAsset as createAssetRule,
  updateAsset as updateAssetRule,
  type AssetPatch,
  type NewAsset,
} from '../domain/catalog';
import { comparePrefix, FIXTURE_TYPES, footprint, GRID, nextPrefix, snapCenter, snapToGrid } from '../domain/fixtureTypes';
import { faceRoom, nextWall, snapToWall, wallSpot } from '../domain/wall';
import { saveLayout, validateLayout, type LayoutIssue } from '../domain/layout';
import { ROOM } from '../domain/room';
import { isAdmin } from '../domain/ruleHelpers';
import { CATEGORIES } from '../domain/categories';
import { createSeed } from '../domain/seed';
import { uuid } from '../lib/uuid';
import { callRpc, type RpcResult } from '../data/rpc';
import { loadWorkspace } from '../data/loadWorkspace';
import { loadTeamAdmin, type ActiveInviteLink, type PendingInvitation } from '../data/loadTeamAdmin';
import { subscribeWorkspace, type ChannelStatus } from '../data/realtime';
import type { Category, Fixture, FixtureType, GearState, OpContext, ReturnCondition, Role, RuleError, RuleResult, Slot, User } from '../domain/types';
import { wallSearchOrder, type Quarter } from '../domain/viewQuarter';

/** `team` exists only online (the tab is hidden in demo). */
export type View = 'explore' | 'list' | 'activity' | 'team';
export type Selection =
  | { kind: 'asset'; id: string }
  | { kind: 'fixture'; id: string }
  | { kind: 'slot'; id: string }
  // ZESPÓŁ (online): a person, a pending invitation, the invite form, the join link. Only while `view` is `team`.
  | { kind: 'member'; id: string }
  | { kind: 'invitation'; id: string }
  | { kind: 'team-invite' }
  | { kind: 'team-link' }
  | null;

const TEAM_KINDS: ReadonlySet<string> = new Set(['member', 'invitation', 'team-invite', 'team-link']);
/** A selection that belongs to the ZESPÓŁ tab (shown by its cards, cleared on leaving the tab). */
export const isTeamSelection = (sel: Selection): boolean => !!sel && TEAM_KINDS.has(sel.kind);
/** Team selections only an admin can have open. */
const isAdminTeamSelection = (sel: Selection): boolean =>
  sel?.kind === 'invitation' || sel?.kind === 'team-invite' || sel?.kind === 'team-link';

/** Errors the store reports: rule errors (also returned by the RPCs) plus the online-only ones. */
export type StoreError = RuleError | 'NETWORK' | 'SERVER_ERROR' | 'NOT_MEMBER' | 'LAST_ADMIN' | 'HAS_LOANS' | 'ALREADY_INVITED' | 'ALREADY_MEMBER' | 'INVITE_INVALID' | 'MEMBER_GONE';
export type DataMode = 'demo' | 'online';
export type DataStatus = 'idle' | 'loading' | 'ready' | 'error';
/** Realtime connection (online): `off` in demo, `connecting` until the channel joins, `offline` after it dropped. */
export type LiveStatus = 'off' | 'connecting' | 'live' | 'offline';

/** Debounce of the reload after Realtime events: a burst (e.g. a layout save writing many slots) reloads once. */
export const LIVE_RELOAD_DELAY = 300;
/** A burst that never pauses (events keep coming) still reloads at most this long after its first event. */
export const LIVE_RELOAD_MAX_WAIT = 2000;

/** Admin-only team data (online): pending invitations and the active invite link. */
export interface TeamState { invitations: PendingInvitation[]; link: ActiveInviteLink | null; status: DataStatus }
const emptyTeam = (): TeamState => ({ invitations: [], link: null, status: 'idle' });

/** Build-mode draft (not persisted). `baseVersion` is `data.layoutVersion` at entry; `dirty` once the draft changed. */
export interface BuildState {
  draft: Fixture[];
  selectedId: string | null;
  baseVersion: number;
  dirty: boolean;
  /** A save of this draft is in flight. */
  saving: boolean;
  /** The draft of the latest save attempt (`n` counts attempts): its error shows only while the draft is unchanged. */
  attempt: { draft: Fixture[]; n: number } | null;
  /** The draft a failed add (no free spot) was tried on: „Brak wolnego miejsca” shows only while the draft is unchanged. */
  noRoomDraft?: Fixture[] | null;
}

export interface GearStore {
  data: GearState;
  currentUserId: string;
  view: View;
  selection: Selection;
  focus: { assetId: string; nonce: number } | null;
  /** 3D view quarter (90° steps, see scene/viewQuarter); view state only, never persisted. */
  viewQuarter: Quarter;
  /**
   * The quarter the camera is nearest to right now: equals `viewQuarter` except during an animated turn, where it
   * switches half way (walls and fixture labels follow it). Set by the scene's CameraRig.
   */
  shownQuarter: Quarter;
  lastError: StoreError | null;
  build: BuildState | null;
  /** `demo`: local seed + localStorage; `online`: data from Supabase, actions via RPC, nothing persisted. */
  mode: DataMode;
  workspaceId: string | null;
  dataStatus: DataStatus;
  /** Layout problems the server reported with `INVALID_LAYOUT` (online); null when none. */
  layoutIssues: LayoutIssue[] | null;
  team: TeamState;
  live: LiveStatus;
  /** Build mode only: a reload brought a higher `layoutVersion` than `build.baseVersion` (someone else saved a layout). */
  layoutChangedRemotely: boolean;
  /** Reloads invitations and the invite link. No-op in demo and for non-admins (RLS would return nothing anyway). */
  reloadTeam(): Promise<void>;
  createInvitation(email: string, role: Role): Promise<boolean>;
  revokeInvitation(invitationId: string): Promise<boolean>;
  createInviteLink(): Promise<boolean>;
  revokeInviteLink(): Promise<boolean>;
  setMemberRole(userId: string, role: Role): Promise<boolean>;
  removeMember(userId: string): Promise<boolean>;
  /** Own profile (online only; false in demo): RPC, then the workspace reload refreshes data.users. */
  updateProfile(displayName: string): Promise<boolean>;
  /** `null` returns to initials. */
  setAvatar(key: string | null): Promise<boolean>;
  /** Own position (Stanowisko): trimmed, blank clears, max 40 code points (else lastError INVALID_INPUT). Online → RPC; demo → local state. */
  setPosition(position: string): Promise<boolean>;
  /** Switches to online mode for `userId` in `workspaceId`: clears everything first, then loads the workspace. */
  startOnline(userId: string, workspaceId: string): Promise<void>;
  /** Reloads the workspace (online only). False when not online, on a network error or when superseded. */
  reloadWorkspace(): Promise<boolean>;
  /** Leaves online mode: drops all workspace data and returns to a fresh demo seed. */
  stopOnline(): void;
  checkoutAsset(assetId: string, opts?: { note?: string }, operationId?: string): Promise<boolean>;
  /** Sets or clears (empty text) the note of the active loan; borrower or admin. */
  setLoanNote(assetId: string, note: string, operationId?: string): Promise<boolean>;
  returnAsset(
    assetId: string,
    opts: { condition: ReturnCondition; note?: string; slotId?: string },
    operationId?: string,
  ): Promise<boolean>;
  reportIssue(assetId: string, description: string, operationId?: string): Promise<boolean>;
  resolveIssue(issueId: string, operationId?: string): Promise<boolean>;
  select(sel: Selection): void;
  setView(v: View): void;
  setViewQuarter(q: Quarter): void;
  setShownQuarter(q: Quarter): void;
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
  saveBuild(operationId?: string): Promise<boolean>;
  createAsset(input: NewAsset, operationId?: string): Promise<boolean>;
  updateAsset(assetId: string, patch: AssetPatch, operationId?: string): Promise<boolean>;
  archiveAsset(assetId: string, operationId?: string): Promise<boolean>;
}

export interface TeamMember { user: User; loans: { assetId: string; name: string; assetCode: string; category: Category; since: string; note?: string }[] }

/** Members (admins first, then by name) with the gear each currently has checked out. */
export function teamOf(s: Pick<GearStore, 'data'>): TeamMember[] {
  const { users, loans, assets } = s.data;
  return users
    .map((user) => ({
      user,
      loans: loans
        .filter((l) => l.borrowerId === user.id && !l.returnedAt)
        .flatMap((l) => {
          const a = assets.find((x) => x.id === l.assetId);
          return a ? [{ assetId: a.id, name: a.name, assetCode: a.assetCode, category: a.category, since: l.checkedOutAt, ...(l.note !== undefined ? { note: l.note } : {}) }] : [];
        }),
    }))
    .sort((a, b) =>
      Number(b.user.role === 'admin') - Number(a.user.role === 'admin') || a.user.name.localeCompare(b.user.name, 'pl'));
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
    case 'NOT_ON_WALL':
      return `${name(issue.fixtureId)} musi wisieć na ścianie.`;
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

export const errorMessage: Record<StoreError, string> = {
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
  SLOT_MOUNT_MISMATCH: 'Ten sprzęt nie pasuje do tego miejsca.',
  SLOT_OCCUPIED: 'To miejsce jest już zajęte.',
  INVALID_INPUT: 'Nieprawidłowe dane.',
  NOT_MEMBER: 'Nie należysz już do tej organizacji.',
  LAST_ADMIN: 'Zespół musi mieć co najmniej jednego admina.',
  // The UI appends the names of the gear still checked out.
  HAS_LOANS: 'Najpierw zwróć sprzęt.',
  ALREADY_INVITED: 'Ten adres ma już oczekujące zaproszenie.',
  ALREADY_MEMBER: 'Ta osoba już należy do zespołu.',
  INVITE_INVALID: 'Zaproszenie lub kod jest nieważny albo wygasł.',
  // The target of a team action is no longer a member (removed meanwhile). Not NOT_MEMBER: that one means *you*.
  MEMBER_GONE: 'Ta osoba nie należy już do zespołu.',
  NETWORK: 'Brak połączenia z serwerem. Spróbuj ponownie.',
  // The server answered with a fault (missing function, deadlock, permission...): retrying is safe, operation ids are idempotent.
  SERVER_ERROR: 'Coś poszło nie tak. Spróbuj ponownie.',
};

/**
 * Server error codes that mean someone else already changed the state (the local view is stale): reload, so the UI
 * stops offering an action that can only fail again.
 */
const RELOAD_ON: ReadonlySet<StoreError> = new Set<StoreError>([
  'NOT_AVAILABLE', 'LAYOUT_CONFLICT', 'ACTIVE_LOAN', 'UNKNOWN_ASSET', 'UNKNOWN_ISSUE', 'UNKNOWN_SLOT', 'NO_ACTIVE_LOAN',
  'OPEN_ISSUE', 'ISSUE_ALREADY_OPEN', 'SLOT_OCCUPIED', 'SLOT_MOUNT_MISMATCH', 'NOT_BORROWER', 'HAS_LOANS', 'NOT_ADMIN', 'INVITE_INVALID', 'MEMBER_GONE',
]);

/** An RPC error code as a store error; an unknown code is reported as invalid input rather than an empty alert. */
const toStoreError = (code: string): StoreError =>
  Object.hasOwn(errorMessage, code) ? (code as StoreError) : 'INVALID_INPUT';

/** Workspace state before anything is loaded: online mode never shows the demo seed or a previous organisation. */
const emptyData = (): GearState => ({
  users: [], fixtures: [], slots: [], assets: [], loans: [], issues: [], events: [], layoutVersion: 0, nextFixturePrefix: 'A',
});

/** `selection` / `focus` that point at something missing from `data` become null (archived assets still exist). */
function pruneSelection(s: Pick<GearStore, 'selection' | 'focus'>, data: GearState): Partial<GearStore> {
  const sel = s.selection;
  const gone = (sel?.kind === 'asset' && !data.assets.some((a) => a.id === sel.id))
    || (sel?.kind === 'fixture' && !data.fixtures.some((f) => f.id === sel.id))
    || (sel?.kind === 'slot' && !data.slots.some((sl) => sl.id === sel.id))
    || (sel?.kind === 'member' && !data.users.some((u) => u.id === sel.id));
  const focusGone = !!s.focus && !data.assets.some((a) => a.id === s.focus!.assetId);
  return { ...(gone ? { selection: null } : {}), ...(focusGone ? { focus: null } : {}) };
}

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
      // Bumped by startOnline/stopOnline: a request that started under another session must not write its result.
      let generation = 0;
      // Only the latest reload may apply its result (an older one finishing later would show stale data).
      let reloadSeq = 0;
      let teamSeq = 0;
      // Realtime (online): the channel of the current session and the pending debounced reload.
      let unsubscribe: (() => void) | null = null;
      let liveTimer: ReturnType<typeof setTimeout> | null = null;
      // Started by the first event of a burst: caps the debounce (LIVE_RELOAD_MAX_WAIT).
      let liveMaxTimer: ReturnType<typeof setTimeout> | null = null;
      // While our own save_layout runs, its reload must not read as someone else's layout change.
      /** The attempt of the layout save in flight (online); only that save clears it. */
      let savingLayout: object | null = null;

      const cancelLiveReload = () => {
        if (liveTimer !== null) clearTimeout(liveTimer);
        if (liveMaxTimer !== null) clearTimeout(liveMaxTimer);
        liveTimer = null;
        liveMaxTimer = null;
      };
      /** Closes the channel and drops a pending reload (stopOnline, account switch). */
      const stopLive = () => {
        cancelLiveReload();
        unsubscribe?.();
        unsubscribe = null;
      };
      /** Reload after a Realtime signal: the workspace, then the team data (no request for a non-admin). */
      const liveReload = async (gen: number) => {
        cancelLiveReload();
        if (gen !== generation) return;
        await get().reloadWorkspace();
        if (gen !== generation) return;
        await get().reloadTeam();
      };
      /** Opens the workspace channel once per session (after the first successful load). */
      const startLive = (workspaceId: string) => {
        if (unsubscribe) return;
        const gen = generation;
        // After a failed first load the status was `offline`: the channel is joining now.
        set({ live: 'connecting' });
        unsubscribe = subscribeWorkspace(workspaceId, {
          onChange: () => {
            if (gen !== generation) return;
            if (liveTimer !== null) clearTimeout(liveTimer);
            liveTimer = setTimeout(() => void liveReload(gen), LIVE_RELOAD_DELAY);
            liveMaxTimer ??= setTimeout(() => void liveReload(gen), LIVE_RELOAD_MAX_WAIT);
          },
          onStatus: (status: ChannelStatus) => {
            if (gen !== generation) return;
            if (status !== 'SUBSCRIBED') {
              // No reload while the channel is down: the rejoin reloads whatever was missed.
              cancelLiveReload();
              set({ live: 'offline' });
              return;
            }
            set({ live: 'live' });
            // First join: catches changes made between the load and the join. Rejoin: whatever was missed offline.
            void liveReload(gen);
          },
        });
      };

      const applyLocal = (op: (ctx: OpContext, data: GearState) => RuleResult, operationId?: string): boolean => {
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

      /**
       * Calls an RPC (online). Success: reload the workspace. Error: `lastError` = code, and for codes that mean the
       * view is stale, reload too. A result arriving after startOnline/stopOnline changed the session is dropped.
       */
      const remote = async (name: string, args: Record<string, unknown>): Promise<RpcResult> => {
        const gen = generation;
        const res = await callRpc(name, args);
        if (gen !== generation) return { ok: false, error: 'NETWORK' };
        if (res.ok) {
          set({ lastError: null });
          await get().reloadWorkspace();
          return res;
        }
        const code = toStoreError(res.error);
        set({ lastError: code });
        if (RELOAD_ON.has(code)) await get().reloadWorkspace();
        return res;
      };

      /** Shared path of every mutating action: the local rule in demo mode, the RPC in online mode. */
      const run = (
        local: (ctx: OpContext, data: GearState) => RuleResult,
        online: (operationId: string) => [name: string, args: Record<string, unknown>],
        operationId?: string,
      ): Promise<boolean> => {
        if (get().mode !== 'online') return Promise.resolve(applyLocal(local, operationId));
        const [name, args] = online(operationId ?? uuid());
        return remote(name, args).then((r) => r.ok);
      };

      /** Applies `fn` to the draft and marks it dirty; no-op outside build mode or when `fn` returns null. */
      const editDraft = (fn: (b: BuildState) => Partial<BuildState> | null) =>
        set((s) => {
          const patch = s.build && fn(s.build);
          return s.build && patch ? { build: { ...s.build, ...patch, dirty: true }, layoutIssues: null } : {};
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
      /** Team action (online, admin by RPC): success reloads the workspace (in `remote`) and the team data. */
      const teamAction = async (name: string, args: Record<string, unknown>): Promise<boolean> => {
        if (get().mode !== 'online') return false;
        const gen = generation;
        const res = await remote(name, args);
        if (gen !== generation) return false;
        // On a server-side refusal the team list may be stale too (e.g. an invitation accepted meanwhile).
        if (res.ok || res.error !== 'NETWORK') await get().reloadTeam();
        return res.ok;
      };

      return {
        data: createSeed(),
        currentUserId: USER_DEFAULT,
        view: 'explore',
        selection: null,
        focus: null,
        viewQuarter: 0,
        shownQuarter: 0,
        lastError: null,
        build: null,
        mode: 'demo',
        workspaceId: null,
        dataStatus: 'idle',
        layoutIssues: null,
        team: emptyTeam(),
        live: 'off',
        layoutChangedRemotely: false,
        reloadTeam: async () => {
          const { mode, workspaceId, team } = get();
          if (mode !== 'online' || !workspaceId) return;
          if (!isAdminUser()) {
            // Demoted (or never an admin): drop what an admin session had loaded.
            teamSeq++;
            if (team.status !== 'idle' || team.invitations.length || team.link) set({ team: emptyTeam() });
            if (isAdminTeamSelection(get().selection)) set({ selection: null });
            return;
          }
          const gen = generation;
          const seq = ++teamSeq;
          if (team.status !== 'ready') set({ team: { ...team, status: 'loading' } });
          const res = await loadTeamAdmin(workspaceId);
          if (gen !== generation || seq !== teamSeq) return;
          if (!res.ok) {
            set((s) => ({ team: { ...s.team, status: s.team.status === 'ready' ? 'ready' : 'error' } }));
            return;
          }
          // An invitation accepted or revoked meanwhile closes its card.
          const sel = get().selection;
          const gone = sel?.kind === 'invitation' && !res.invitations.some((i) => i.id === sel.id);
          set({ team: { invitations: res.invitations, link: res.link, status: 'ready' }, ...(gone ? { selection: null } : {}) });
        },
        createInvitation: (email, role) => teamAction('create_invitation', { p_email: email, p_role: role }),
        revokeInvitation: (id) => teamAction('revoke_invitation', { p_invitation_id: id }),
        createInviteLink: () => teamAction('create_invite_link', {}),
        revokeInviteLink: () => teamAction('revoke_invite_link', {}),
        setMemberRole: (userId, role) => teamAction('set_member_role', { p_user_id: userId, p_role: role }),
        removeMember: (userId) => teamAction('remove_member', { p_user_id: userId }),
        updateProfile: (displayName) =>
          get().mode === 'online' ? remote('update_profile', { p_display_name: displayName }).then((r) => r.ok) : Promise.resolve(false),
        setAvatar: (key) =>
          get().mode === 'online' ? remote('set_avatar', { p_key: key }).then((r) => r.ok) : Promise.resolve(false),
        setPosition: (position) => {
          const pos = normalizePosition(position);
          if (pos !== null && positionLength(pos) > POSITION_MAX) {
            set({ lastError: 'INVALID_INPUT' });
            return Promise.resolve(false);
          }
          if (get().mode === 'online') return remote('set_position', { p_position: position }).then((r) => r.ok);
          const { data, currentUserId } = get();
          set({
            lastError: null,
            data: { ...data, users: data.users.map((u) => {
              if (u.id !== currentUserId) return u;
              const { position: _old, ...rest } = u;
              return pos === null ? rest : { ...rest, position: pos };
            }) },
          });
          return Promise.resolve(true);
        },
        startOnline: async (userId, workspaceId) => {
          generation++;
          teamSeq++;
          stopLive();
          // One set: the mode flips together with the data swap, so persist never sees org data in demo mode.
          set({
            mode: 'online',
            workspaceId,
            currentUserId: userId,
            data: emptyData(),
            dataStatus: 'loading',
            view: 'explore',
            selection: null,
            focus: null,
            build: null,
            lastError: null,
            layoutIssues: null,
            team: emptyTeam(),
            live: 'connecting',
            layoutChangedRemotely: false,
          });
          await get().reloadWorkspace();
        },
        reloadWorkspace: async () => {
          const { mode, workspaceId } = get();
          if (mode !== 'online' || !workspaceId) return false;
          const gen = generation;
          const seq = ++reloadSeq;
          // A background reload keeps showing the loaded data; only a first load / retry shows the loading state.
          if (get().dataStatus !== 'ready') set({ dataStatus: 'loading' });
          const res = await loadWorkspace(workspaceId);
          if (gen !== generation || seq !== reloadSeq) return false;
          if (!res.ok) {
            // A failed first load (or retry of it): no channel yet, so the connection status is `offline`, not `connecting`.
            if (get().dataStatus !== 'ready') set({ dataStatus: 'error', ...(unsubscribe ? {} : { live: 'offline' as const }) });
            return false;
          }
          set((s) => ({
            data: res.state,
            dataStatus: 'ready',
            ...pruneSelection(s, res.state),
            ...(s.build && !savingLayout && res.state.layoutVersion > s.build.baseVersion ? { layoutChangedRemotely: true } : {}),
          }));
          startLive(workspaceId);
          return true;
        },
        stopOnline: () => {
          generation++;
          teamSeq++;
          stopLive();
          set({
            live: 'off',
            layoutChangedRemotely: false,
            team: emptyTeam(),
            mode: 'demo',
            workspaceId: null,
            dataStatus: 'idle',
            data: createSeed(),
            currentUserId: USER_DEFAULT,
            view: 'explore',
            selection: null,
            focus: null,
            build: null,
            lastError: null,
            layoutIssues: null,
          });
        },
        checkoutAsset: (assetId, opts, operationId) => {
          const note = normalizeNote(opts?.note);
          return run(
            (ctx, d) => checkout(d, assetId, ctx, note),
            (op) => ['checkout_asset', { p_asset_id: assetId, p_operation_id: op, ...(note !== undefined ? { p_note: note } : {}) }],
            operationId,
          );
        },
        setLoanNote: (assetId, note, operationId) =>
          run(
            (ctx, d) => setLoanNote(d, assetId, note, ctx),
            (op) => ['set_loan_note', { p_asset_id: assetId, p_note: note, p_operation_id: op }],
            operationId,
          ),
        returnAsset: (assetId, opts, operationId) =>
          run(
            (ctx, d) => returnAsset(d, assetId, opts, ctx),
            (op) => ['return_asset', {
              p_asset_id: assetId,
              p_condition: opts.condition,
              p_note: opts.note ?? null,
              p_slot_id: opts.slotId ?? null,
              p_operation_id: op,
            }],
            operationId,
          ),
        reportIssue: (assetId, description, operationId) =>
          run(
            (ctx, d) => reportIssue(d, assetId, description, ctx),
            (op) => ['report_issue', { p_asset_id: assetId, p_description: description, p_operation_id: op }],
            operationId,
          ),
        resolveIssue: (issueId, operationId) =>
          run(
            (ctx, d) => resolveIssue(d, issueId, ctx),
            (op) => ['resolve_issue', { p_issue_id: issueId, p_operation_id: op }],
            operationId,
          ),
        // A rule error belongs to the card it happened on; drop it when the selection changes.
        select: (selection) => set({ selection, lastError: null }),
        // ZESPÓŁ starts without a selection and its selection never outlives the tab (`Pokaż` selects an asset first,
        // which survives the switch to EXPLORE).
        setViewQuarter: (viewQuarter) => set({ viewQuarter }),
        // Called on every frame of a turn: only a real change may notify listeners (and the persist write).
        setShownQuarter: (shownQuarter) => {
          if (get().shownQuarter !== shownQuarter) set({ shownQuarter });
        },
        setView: (view) =>
          set((s) => {
            if (view === s.view) return {};
            const sel = s.selection;
            const clear = view === 'team' ? sel != null && !isTeamSelection(sel) : isTeamSelection(sel);
            return clear ? { view, selection: null, lastError: null } : { view };
          }),
        // Build mode is admin-only: switching to a member drops the draft.
        setCurrentUser: (currentUserId) => {
          // Online the user comes from the session; the demo switch must not pose as another (seed) user.
          if (get().mode === 'online') return;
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
        // Online this would put the seed into a live workspace session (and seed ids into RPCs): no-op.
        resetDemo: () =>
          get().mode === 'online' ? undefined : set({
            data: createSeed(),
            currentUserId: USER_DEFAULT,
            selection: null,
            focus: null,
            lastError: null,
            view: 'explore',
            build: null,
            layoutIssues: null,
          }),
        enterBuild: () => {
          if (get().build) return;
          if (!isAdminUser()) {
            set({ lastError: 'NOT_ADMIN' });
            return;
          }
          const { data } = get();
          set({
            build: {
              draft: data.fixtures.map((f) => ({ ...f })),
              selectedId: null,
              baseVersion: data.layoutVersion,
              dirty: false,
              saving: false,
              attempt: null,
            },
            layoutChangedRemotely: false,
            lastError: null,
            layoutIssues: null,
          });
        },
        exitBuild: () => set({ build: null, lastError: null, layoutIssues: null, layoutChangedRemotely: false }),
        addDraftFixture: (type) => {
          const { build, data } = get();
          if (!build) return false;
          // A wall-mounted fixture goes to the first free spot on any wall, the two walls visible in the current view first;
          // floor fixtures to the first free floor spot.
          const spot = FIXTURE_TYPES[type].wallMounted ? wallSpot(build.draft, type, wallSearchOrder(get().shownQuarter)) : freeSpot(build.draft, type);
          if (!spot) {
            // Not an edit: the draft stays clean and server issues stay (no editDraft).
            set({ build: { ...build, noRoomDraft: build.draft } });
            return false;
          }
          const prefix = draftPrefix(build.draft, data.nextFixturePrefix);
          const fixture: Fixture = {
            id: `F-${prefix}`, type, prefix, label: `${FIXTURE_TYPES[type].label} ${prefix}`, rotation: 0, ...spot,
          };
          editDraft((b) => ({ draft: [...b.draft, fixture], selectedId: fixture.id }));
          return true;
        },
        // A wall-mounted fixture snaps to the nearer wall (rotation follows the wall); floor fixtures snap to the grid
        // and, dropped against a wall, turn their front to the room.
        moveDraftFixture: (id, x, z) =>
          mapFixture(id, (f) => ({
            ...f,
            ...(FIXTURE_TYPES[f.type].wallMounted ? snapToWall(f.type, x, z) : faceRoom({ ...f, ...snapCenter(f.type, f.rotation, x, z) })),
          })),
        // A wall-mounted fixture moves to the next wall, even onto another fixture (as a floor fixture
        // rotates regardless; validateLayout reports the OVERLAP).
        rotateDraftFixture: (id) =>
          mapFixture(id, (f) => {
            if (FIXTURE_TYPES[f.type].wallMounted) return { ...f, ...nextWall(f) };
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
        saveBuild: async (operationId) => {
          const { build: current, mode } = get();
          if (!current || current.saving) return false;
          const attempt = { draft: current.draft, n: (current.attempt?.n ?? 0) + 1 };
          const build: BuildState = { ...current, saving: true, attempt };
          set({ build });
          // A build left and re-entered meanwhile has its own attempt: a late result of this save must not touch it.
          const mine = () => get().build?.attempt === attempt;
          /** Not saved: the draft (with any edits made meanwhile) stays and can be saved again. */
          const failed = () => {
            if (mine()) set((s) => ({ build: { ...s.build!, saving: false } }));
            return false;
          };
          if (mode === 'online') {
            set({ layoutIssues: null });
            const gen = generation;
            savingLayout = attempt;
            let res: RpcResult;
            try {
              res = await remote('save_layout', {
                p_fixtures: build.draft,
                p_expected_version: build.baseVersion,
                p_operation_id: operationId ?? uuid(),
              });
            } catch (e) {
              failed();
              throw e;
            } finally {
              if (savingLayout === attempt) savingLayout = null;
            }
            // A new session (startOnline/stopOnline) already reset the build.
            if (gen !== generation) return false;
            if (!res.ok) {
              if (!mine()) return false;
              // Not saved: a newer layout on the server now is someone else's change (e.g. LAYOUT_CONFLICT).
              const s = get();
              if (s.build && s.data.layoutVersion > s.build.baseVersion) set({ layoutChangedRemotely: true });
              // The draft stays (also on LAYOUT_CONFLICT, where only the base data was reloaded).
              if (res.error === 'INVALID_LAYOUT' && res.issues) set({ layoutIssues: res.issues as LayoutIssue[] });
              return failed();
            }
            // The save's own reload can be overtaken by a Realtime reload of the same save (on a slow link the 300 ms
            // debounce ends first), which drops its result: leaving build mode now would show the old layout for a
            // moment and then jump. Load once more (this reload is now the latest), so the saved world appears at once.
            if (mine() && get().data.layoutVersion <= build.baseVersion) await get().reloadWorkspace();
            if (gen !== generation) return false;
            // Saved on the server; a build left and re-entered meanwhile is a new draft and stays open.
            if (mine()) set({ build: null, lastError: null, layoutChangedRemotely: false });
            return true;
          }
          const ok = applyLocal((ctx, d) => saveLayout(d, build.draft, build.baseVersion, ctx), operationId);
          if (!ok) return failed();
          // A selection on a fixture or slot the save removed would point at nothing.
          const { selection, data } = get();
          const gone = (selection?.kind === 'fixture' && !data.fixtures.some((f) => f.id === selection.id))
            || (selection?.kind === 'slot' && !data.slots.some((sl) => sl.id === selection.id));
          set({ build: null, lastError: null, layoutChangedRemotely: false, ...(gone ? { selection: null } : {}) });
          return true;
        },
        createAsset: (input, operationId) =>
          run(
            (ctx, d) => createAssetRule(d, input, ctx),
            (op) => ['create_asset', {
              p_name: input.name,
              p_category: input.category,
              p_serial: input.serial ?? null,
              p_home_slot_id: input.homeSlotId,
              p_operation_id: op,
            }],
            operationId,
          ),
        updateAsset: (assetId, patch, operationId) =>
          run(
            (ctx, d) => updateAssetRule(d, assetId, patch, ctx),
            (op) => {
              // Only the keys the caller set: update_asset checks key presence (`p_patch ? 'serial'`).
              const keys = ['name', 'category', 'serial', 'homeSlotId'] as const;
              const p_patch = Object.fromEntries(keys.filter((k) => patch[k] !== undefined).map((k) => [k, patch[k]]));
              return ['update_asset', { p_asset_id: assetId, p_patch, p_operation_id: op }];
            },
            operationId,
          ),
        archiveAsset: (assetId, operationId) =>
          run(
            (ctx, d) => archiveAssetRule(d, assetId, ctx),
            (op) => ['archive_asset', { p_asset_id: assetId, p_operation_id: op }],
            operationId,
          ),
      };
    },
    {
      name: 'gearroom-poc',
      version: 2,
      // Online: organisation data never goes to localStorage.
      partialize: (s): { data?: GearState; currentUserId?: string } =>
        (s.mode === 'online' ? {} : { data: s.data, currentUserId: s.currentUserId }),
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
