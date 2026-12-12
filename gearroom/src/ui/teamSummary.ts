import type { PendingInvitation } from '../data/loadTeamAdmin';
import type { Category, GearState } from '../domain/types';
import { actorName } from './actorName';
import { compareIso } from './compareTime';

/** „Przegląd zespołu” counters: people in the workspace, people holding gear now, items out with someone. */
export interface TeamCounts { people: number; holding: number; itemsOut: number }

/** Active loans of gear in use (archived left out), the ones the overview counts. */
function activeLoans(data: GearState) {
  return data.loans.flatMap((l) => {
    if (l.returnedAt) return [];
    const asset = data.assets.find((a) => a.id === l.assetId);
    return asset && asset.status !== 'ARCHIVED' ? [{ loan: l, asset }] : [];
  });
}

/** `holding` counts only current members (a deleted or former borrower is not a person on the team). */
export function teamCounts(data: GearState): TeamCounts {
  const loans = activeLoans(data);
  const members = new Set(data.users.map((u) => u.id));
  const holding = new Set(loans.flatMap(({ loan }) => (loan.borrowerId != null && members.has(loan.borrowerId) ? [loan.borrowerId] : [])));
  return { people: data.users.length, holding: holding.size, itemsOut: loans.length };
}

export interface LongLoan { assetId: string; name: string; category: Category; person: string; since: string }

/**
 * The `n` loans out the longest (oldest checkout first; ties by item name). Like `gearHolders`, deleted and former
 * borrowers stay in (named by `actorName`), so the list matches what is really out of the room.
 */
export function longestLoans(data: GearState, n = 3): LongLoan[] {
  return activeLoans(data)
    .map(({ loan, asset }) => ({ assetId: asset.id, name: asset.name, category: asset.category, person: actorName(data, loan.borrowerId), since: loan.checkedOutAt }))
    .sort((a, b) => compareIso(a.since, b.since) || a.name.localeCompare(b.name, 'pl'))
    .slice(0, n);
}

/** Pending invitations, the soonest to expire first: the first `n` and how many more. */
export function invitationsPreview(invitations: PendingInvitation[], n = 3): { shown: PendingInvitation[]; more: number } {
  const sorted = [...invitations].sort((a, b) => compareIso(a.expiresAt, b.expiresAt) || a.email.localeCompare(b.email, 'pl'));
  return { shown: sorted.slice(0, n), more: Math.max(0, sorted.length - n) };
}
