import { assetInSlot } from '../domain/selectors';
import { useGearStore } from '../store/useGearStore';
import { AssetCard } from './AssetCard';
import { StatusBadge } from './StatusBadge';

/** Desktop: details in a side column. */
export function SidePanel() {
  return (
    <aside className="side-panel" aria-label="Panel szczegółów">
      <SidePanelContent />
    </aside>
  );
}

/** Panel body shared by the desktop side column and the mobile bottom sheet. */
export function SidePanelContent() {
  const data = useGearStore((s) => s.data);
  const selection = useGearStore((s) => s.selection);
  const select = useGearStore((s) => s.select);

  let body;
  if (!selection) {
    body = <p className="side-panel__hint">Wybierz sprzęt z listy, wyszukiwarki lub sceny.</p>;
  } else if (selection.kind === 'asset') {
    body = <AssetCard assetId={selection.id} />;
  } else if (selection.kind === 'fixture') {
    const fixture = data.fixtures.find((f) => f.id === selection.id);
    const slots = data.slots.filter((s) => s.fixtureId === selection.id);
    body = (
      <section>
        <h2>{fixture?.label ?? 'Regał'}</h2>
        <ul className="side-panel__slots">
          {slots.map((slot) => {
            const asset = assetInSlot(data, slot.id);
            return (
              <li key={slot.id}>
                <span className="side-panel__slot-label">{slot.label}</span>
                {asset ? (
                  <button type="button" onClick={() => select({ kind: 'asset', id: asset.id })}>
                    {asset.name} <StatusBadge status={asset.status} />
                  </button>
                ) : (
                  <span>Wolne miejsce</span>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    );
  } else {
    const slot = data.slots.find((s) => s.id === selection.id);
    const asset = slot ? assetInSlot(data, slot.id) : undefined;
    body = (
      <section>
        <h2>{slot?.label ?? 'Slot'}</h2>
        <p>{asset ? `Puste miejsce · przypisane: ${asset.name}` : 'Wolne miejsce'}</p>
        {asset && (
          <button type="button" className="btn" onClick={() => select({ kind: 'asset', id: asset.id })}>
            Otwórz kartę
          </button>
        )}
      </section>
    );
  }

  return body;
}
