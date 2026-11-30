import type { Asset } from './types';

export function searchAssets(assets: Asset[], query: string): Asset[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...assets];
  return assets.filter((a) => [a.name, a.assetCode, a.serial].some((v) => v?.toLowerCase().includes(q)));
}
