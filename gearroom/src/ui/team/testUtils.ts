import { vi } from 'vitest';
import { useAuthStore } from '../../auth/useAuthStore';
import { createSeed } from '../../domain/seed';
import type { GearState, Loan, User } from '../../domain/types';
import type { PendingInvitation } from '../../data/loadTeamAdmin';
import { useGearStore, type StoreError } from '../../store/useGearStore';

export const ORG = 'Studio A';
export const SINCE = '2026-12-01T12:00:00.000Z';
/** Fixed "now" for relative texts: SINCE is two calendar days earlier in any time zone within ±11 h. */
export const NOW = new Date('2026-12-03T12:00:00.000Z');
export const MAT: User = { id: 'u-mat', name: 'Mateusz Wróbel', role: 'admin', email: 'mateusz@studio-a.test' };
export const PIO: User = { id: 'u-pio', name: 'Piotrek Nowak', role: 'member', email: 'piotrek@studio-a.test' };
export const INV: PendingInvitation = { id: 'i1', email: 'ola@x.pl', role: 'admin', expiresAt: '2026-12-09T12:00:00.000Z' };

export const PIO_LOAN: Loan = { id: 'l1', assetId: 'GR-0001', borrowerId: PIO.id, checkedOutAt: SINCE };

export function data(users: User[] = [MAT, PIO], loans: Loan[] = [PIO_LOAN]): GearState {
  return { ...createSeed(), users, loans };
}

/** Store action mock: resolves with `ok`, otherwise sets `lastError` = `code` (like the real store). */
export const action = (code?: StoreError, effect?: () => void) =>
  vi.fn(async () => {
    if (code) {
      effect?.();
      useGearStore.setState({ lastError: code });
      return false;
    }
    effect?.();
    useGearStore.setState({ lastError: null });
    return true;
  });

export function online(userId: string, users?: User[], loans?: Loan[]) {
  useGearStore.setState({
    mode: 'online',
    workspaceId: 'ws-1',
    dataStatus: 'ready',
    currentUserId: userId,
    data: data(users, loans),
    view: 'team',
    selection: null,
    team: { invitations: [], link: null, status: 'ready' },
  });
  useAuthStore.setState({
    phase: 'member',
    profile: { id: userId, email: 'x@y.pl', displayName: 'X' },
    session: null,
    membership: { workspaceId: 'ws-1', workspaceName: ORG, role: users?.find((u) => u.id === userId)?.role ?? (userId === MAT.id ? 'admin' : 'member') },
  });
}

/** matchMedia stub: `mobile` decides MOBILE_QUERY. */
export function stubMedia(mobile: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: mobile && query.includes('max-width'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}
