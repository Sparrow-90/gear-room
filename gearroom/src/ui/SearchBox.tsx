import { useEffect, useRef, useState, type RefObject } from 'react';
import { searchAssets } from '../domain/search';
import { MOBILE_QUERY } from '../styles/breakpoints';
import { useGearStore } from '../store/useGearStore';
import { StatusBadge } from './StatusBadge';
import { useMediaQuery } from './useMediaQuery';
import { noBreakHyphen } from './displayName';

export function SearchBox({ inputRef, onChoose }: {
  inputRef?: RefObject<HTMLInputElement | null>;
  /** Called after a result is chosen (TopBar collapses its mobile search cell). */
  onChoose?: () => void;
}) {
  const assets = useGearStore((s) => s.data.assets);
  const focusAsset = useGearStore((s) => s.focusAsset);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const ownInputRef = useRef<HTMLInputElement>(null);
  const input = inputRef ?? ownInputRef;
  const isMobile = useMediaQuery(MOBILE_QUERY);

  const results = query.trim() ? searchAssets(assets, query) : [];
  const showList = open && query.trim().length > 0;

  // Close on a pointer press outside the box (covers browsers that do not focus clicked buttons).
  useEffect(() => {
    if (!showList) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [showList]);

  const choose = (id: string) => {
    focusAsset(id);
    setQuery('');
    setOpen(false);
    // Desktop: stay in the box for the next search. Mobile: drop the on-screen keyboard.
    if (isMobile) input.current?.blur();
    else input.current?.focus();
    onChoose?.();
  };

  return (
    <div
      ref={rootRef}
      className="search"
      onBlur={(e) => {
        // Focus moved to another element outside the search box (e.g. Tab).
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <input
        ref={input}
        type="search"
        role="searchbox"
        className="search__input"
        placeholder="SZUKAJ: NAZWA, KOD, SERIA"
        aria-label="Szukaj sprzętu"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && showList) {
            // Only close the dropdown; do not let the bottom sheet close as well.
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          } else if (e.key === 'Enter' && showList && results.length > 0) {
            e.preventDefault();
            choose(results[0].id);
          }
        }}
      />
      {showList && (
        // preventDefault keeps focus in the box while clicking a result (Safari does not focus buttons).
        <div className="search__dropdown" onMouseDown={(e) => e.preventDefault()}>
          {results.length === 0 ? (
            <p className="search__empty">Brak wyników. Zmień zapytanie.</p>
          ) : (
            <ul>
              {results.map((a) => (
                <li key={a.id}>
                  <button type="button" className="search__item" onClick={() => choose(a.id)}>
                    <span className="search__name">{noBreakHyphen(a.name)}</span>
                    <span className="search__code">{a.assetCode}</span>
                    <StatusBadge status={a.status} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
