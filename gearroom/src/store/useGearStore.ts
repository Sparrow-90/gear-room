import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { checkout, reportIssue, resolveIssue, returnAsset } from '../domain/rules';
import { createSeed } from '../domain/seed';
import { uuid } from '../lib/uuid';
import type { GearState, OpContext, ReturnCondition, RuleError, RuleResult } from '../domain/types';

export type View = 'explore' | 'list' | 'activity';
export type Selection =
  | { kind: 'asset'; id: string }
  | { kind: 'fixture'; id: string }
  | { kind: 'slot'; id: string }
  | null;

export interface GearStore {
  data: GearState;
  currentUserId: string;
  view: View;
  selection: Selection;
  focus: { assetId: string; nonce: number } | null;
  lastError: RuleError | null;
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
};

const USER_DEFAULT = 'u-member';

const isValidData = (d: unknown): d is GearState => {
  const x = d as Partial<GearState> | null | undefined;
  return !!x && typeof x === 'object' && Array.isArray(x.assets) && Array.isArray(x.users)
    && Array.isArray(x.slots) && Array.isArray(x.fixtures) && Array.isArray(x.loans)
    && Array.isArray(x.issues) && Array.isArray(x.events);
};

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

      return {
        data: createSeed(),
        currentUserId: USER_DEFAULT,
        view: 'explore',
        selection: null,
        focus: null,
        lastError: null,
        checkoutAsset: (assetId, operationId) => run((ctx, d) => checkout(d, assetId, ctx), operationId),
        returnAsset: (assetId, opts, operationId) => run((ctx, d) => returnAsset(d, assetId, opts, ctx), operationId),
        reportIssue: (assetId, description, operationId) =>
          run((ctx, d) => reportIssue(d, assetId, description, ctx), operationId),
        resolveIssue: (issueId, operationId) => run((ctx, d) => resolveIssue(d, issueId, ctx), operationId),
        // A rule error belongs to the card it happened on; drop it when the selection changes.
        select: (selection) => set({ selection, lastError: null }),
        setView: (view) => set({ view }),
        setCurrentUser: (currentUserId) => set({ currentUserId }),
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
          }),
      };
    },
    {
      name: 'gearroom-poc',
      version: 1,
      partialize: (s) => ({ data: s.data, currentUserId: s.currentUserId }),
      migrate: (persisted) => {
        const p = persisted as { data?: unknown; currentUserId?: unknown } | null;
        return isValidData(p?.data)
          ? { data: p.data, currentUserId: typeof p.currentUserId === 'string' ? p.currentUserId : USER_DEFAULT }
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
