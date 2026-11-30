import { useState } from 'react';
import { searchAssets } from '../domain/search';
import { useGearStore } from '../store/useGearStore';
import { StatusBadge } from './StatusBadge';

export function SearchBox() {
  const assets = useGearStore((s) => s.data.assets);
  const focusAsset = useGearStore((s) => s.focusAsset);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const results = query.trim() ? searchAssets(assets, query) : [];
  const showList = open && query.trim().length > 0;

  const choose = (id: string) => {
    focusAsset(id);
    setQuery('');
    setOpen(false);
  };

  return (
    <div className="search">
      <input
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
          if (e.key === 'Escape') setOpen(false);
        }}
      />
      {showList && (
        <div className="search__dropdown">
          {results.length === 0 ? (
            <p className="search__empty">Brak wyników. Zmień zapytanie.</p>
          ) : (
            <ul>
              {results.map((a) => (
                <li key={a.id}>
                  <button type="button" className="search__item" onClick={() => choose(a.id)}>
                    <span className="search__name">{a.name}</span>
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
