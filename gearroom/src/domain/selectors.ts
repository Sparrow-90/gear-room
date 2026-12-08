import { activeLoan, openIssue } from './rules';
import type { Asset, AssetStatus, Fixture, GearState, Issue, Loan, Slot, User } from './types';

/** `homeSlot` and `fixture` are undefined when the asset has no home slot (ARCHIVED). */
export interface AssetView { asset: Asset; homeSlot?: Slot; fixture?: Fixture; loan?: Loan; borrower?: User; issue?: Issue }

export function selectAssetView(s: GearState, assetId: string): AssetView | undefined {
  const asset = s.assets.find((a) => a.id === assetId);
  if (!asset) return undefined;
  const homeSlot = asset.homeSlotId === null ? undefined : s.slots.find((sl) => sl.id === asset.homeSlotId);
  const fixture = homeSlot ? s.fixtures.find((f) => f.id === homeSlot.fixtureId) : undefined;
  const loan = activeLoan(s, assetId);
  const borrower = loan && loan.borrowerId != null ? s.users.find((u) => u.id === loan.borrowerId) : undefined;
  const issue = openIssue(s, assetId);
  return { asset, homeSlot, fixture, loan, borrower, issue };
}

export function assetInSlot(s: GearState, slotId: string): Asset | undefined {
  return s.assets.find((a) => a.homeSlotId === slotId);
}

const STATUS_LABELS: Record<AssetStatus, string> = {
  AVAILABLE: 'Dostępny',
  CHECKED_OUT: 'Pobrany',
  NEEDS_ATTENTION: 'Wymaga uwagi',
  ARCHIVED: 'Wycofany',
};

export function statusLabel(status: AssetStatus): string {
  return STATUS_LABELS[status];
}
