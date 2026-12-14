import type { Ref } from 'react';
import { useGearStore } from '../store/useGearStore';
import { stockCounts } from './stockOverview';
import './StockPeek.css';

/**
 * Phone, nothing selected: a bar at the bottom with the warehouse counters. It is the collapsed „Stan magazynu”
 * sheet: activating it opens the full overview (`onOpen`). `hidden` while that sheet is open (kept mounted, so the
 * sheet can hand focus back to it on close).
 */
export function StockPeek({ onOpen, hidden = false, buttonRef }: { onOpen: () => void; hidden?: boolean; buttonRef?: Ref<HTMLButtonElement> }) {
  const assets = useGearStore((s) => s.data.assets);
  const counts = stockCounts({ assets });
  const empty = counts.total === 0;
  const label = empty
    ? 'Stan magazynu: magazyn jest pusty — rozwiń'
    : `Stan magazynu: ${counts.available} dostępne, ${counts.out} pobrane, ${counts.attention} wymaga uwagi — rozwiń`;
  return (
    <button ref={buttonRef} type="button" className="stock-peek" aria-label={label} aria-expanded={false} hidden={hidden} onClick={onOpen}>
      <span className="stock-peek__grip" aria-hidden="true" />
      <span className="stock-peek__text">
        {empty ? (
          'Magazyn jest pusty'
        ) : (
          <span className="stock-peek__stats">
            <span className="stock-peek__stat"><b>{counts.available}</b> dostępne</span>
            <span className="stock-peek__stat"><b>{counts.out}</b> pobrane</span>
            <span className="stock-peek__stat stock-peek__warn" data-warn={counts.attention > 0 || undefined}><b>{counts.attention}</b> wymaga uwagi</span>
          </span>
        )}
      </span>
      <span className="stock-peek__chev" aria-hidden="true">▲</span>
    </button>
  );
}
