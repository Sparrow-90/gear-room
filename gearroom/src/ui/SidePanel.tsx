import { useState } from 'react';
import { occupiedSlotIds } from '../domain/occupancy';
import { assetInSlot } from '../domain/selectors';
import { useGearStore, type Selection } from '../store/useGearStore';
import { AssetCard } from './AssetCard';
import { AssetFormDialog } from './AssetFormDialog';
import { StatusBadge } from './StatusBadge';

/** Panel body shown in the details panel (`BottomSheet`: docked side column on desktop, sheet on mobile). */
export function SidePanelContent() {
  const data = useGearStore((s) => s.data);
  const selection = useGearStore((s) => s.selection);
  const select = useGearStore((s) => s.select);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const isAdmin = data.users.find((u) => u.id === currentUserId)?.role === 'admin';
  // Kept here, not in the slot view: a create selects the new asset, which replaces the slot view with its card.
  const [addToSlot, setAddToSlot] = useState<string | null>(null);
  // „Dodano sprzęt.” belongs to the selection the create made; any later selection drops it.
  const [created, setCreated] = useState<{ selection: Selection; message: string } | null>(null);

  let body;
  if (!selection) {
    body = <p className="side-panel__hint">Wybierz sprzęt z listy, wyszukiwarki lub sceny.</p>;
  } else if (selection.kind === 'asset') {
    body = <AssetCard assetId={selection.id} notice={created?.selection === selection ? created.message : undefined} />;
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
    // Occupancy counts home and last slots (spec decision 1): gear returned here from elsewhere also holds the slot.
    const returnedHere = slot && !asset
      ? data.assets.find((a) => a.status !== 'ARCHIVED' && a.lastSlotId === slot.id)
      : undefined;
    const holder = asset ?? returnedHere;
    const free = !!slot && !occupiedSlotIds(data).has(slot.id);
    let text = 'Wolne miejsce';
    if (asset) text = `Puste miejsce · przypisane: ${asset.name}`;
    else if (returnedHere) text = `Zajęte — ${returnedHere.name} (zwrócony tutaj)`;
    body = (
      <section>
        <h2>{slot?.label ?? 'Slot'}</h2>
        <p>{text}</p>
        {holder && (
          <button type="button" className="btn" onClick={() => select({ kind: 'asset', id: holder.id })}>
            Otwórz kartę
          </button>
        )}
        {isAdmin && slot && free && (
          <button type="button" className="btn btn--primary" onClick={() => setAddToSlot(slot.id)}>
            Dodaj sprzęt tutaj
          </button>
        )}
      </section>
    );
  }

  return (
    <>
      {body}
      <AssetFormDialog
        mode={addToSlot ? 'create' : null}
        presetSlotId={addToSlot ?? undefined}
        onClose={() => {
          useGearStore.getState().clearError();
          setAddToSlot(null);
        }}
        onDone={(message) => {
          setAddToSlot(null);
          setCreated({ selection: useGearStore.getState().selection, message });
        }}
      />
    </>
  );
}
