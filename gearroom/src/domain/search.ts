import type { Asset } from './types';

/** Matches name, asset code or serial (trimmed, case-insensitive). ARCHIVED gear is never a search result. */
export function searchAssets(assets: Asset[], query: string): Asset[] {
  const q = query.trim().toLowerCase();
  const live = assets.filter((a) => a.status !== 'ARCHIVED');
  if (!q) return live;
  return live.filter((a) => [a.name, a.assetCode, a.serial].some((v) => v?.toLowerCase().includes(q)));
}
