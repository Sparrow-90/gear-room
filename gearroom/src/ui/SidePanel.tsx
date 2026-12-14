import { useLayoutEffect, useRef, useState } from 'react';
import { occupiedSlotIds } from '../domain/occupancy';
import { useGearStore, type Selection } from '../store/useGearStore';
import { AssetCard } from './AssetCard';
import { AssetFormDialog } from './AssetFormDialog';
import { wasKeyboardAction } from './motion/inputModality';
import { play } from './motion/play';
import { revealContent } from './motion/reveal';
import { DURATION } from './motion/tokens';
import { StatusBadge } from './StatusBadge';
import { InvitationCard } from './team/InvitationCard';
import { InviteFormCard } from './team/InviteFormCard';
import { JoinLinkCard } from './team/JoinLinkCard';
import { PersonCard } from './team/PersonCard';
import { returnedHereText, slotHolder } from './slotHolder';
import { TeamOverview } from './TeamOverview';
import { WarehouseOverview } from './WarehouseOverview';

/** Panel body shown in the details panel (`BottomSheet`: docked side column on desktop, sheet on mobile). */
export function SidePanelContent() {
  const data = useGearStore((s) => s.data);
  const selection = useGearStore((s) => s.selection);
  const select = useGearStore((s) => s.select);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const isAdmin = data.users.find((u) => u.id === currentUserId)?.role === 'admin';
  const inTeam = useGearStore((s) => s.view === 'team' && s.mode === 'online');
  // Kept here, not in the slot view: a create selects the new asset, which replaces the slot view with its card.
  const [addToSlot, setAddToSlot] = useState<string | null>(null);
  // „Dodano sprzęt.” belongs to the selection the create made; any later selection drops it.
  const [created, setCreated] = useState<{ selection: Selection; message: string } | null>(null);

  // A new selection reveals its content (not the first render, not a data change of the same selection, not a
  // keyboard selection such as Enter on a list row). An asset card slides in from the right instead (mockup §3), 40 ms
  // late when it replaces something. A newer selection cancels a running reveal, so nothing stays half-shown.
  const revealRef = useRef<HTMLDivElement>(null);
  const revealKey = selection ? `${selection.kind}:${'id' in selection ? selection.id : ''}` : '';
  const shownKey = useRef(revealKey);
  useLayoutEffect(() => {
    const prevKey = shownKey.current;
    if (prevKey === revealKey) return;
    shownKey.current = revealKey;
    const root = revealRef.current;
    if (!root || wasKeyboardAction()) return;
    if (revealKey.startsWith('asset:')) {
      const card = root.querySelector('.asset-card');
      const anim = card && play(card, [{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], {
        duration: DURATION.panel,
        delay: prevKey ? 40 : 0,
      });
      return () => anim?.cancel();
    }
    const anims = revealContent(root);
    return () => anims.forEach((a) => a.cancel());
  }, [revealKey]);

  let body;
  if (!selection) {
    body = inTeam ? <TeamOverview /> : <WarehouseOverview />;
  } else if (selection.kind === 'member') {
    body = <PersonCard userId={selection.id} />;
  } else if (selection.kind === 'invitation') {
    body = <InvitationCard invitationId={selection.id} />;
  } else if (selection.kind === 'team-invite') {
    body = <InviteFormCard />;
  } else if (selection.kind === 'team-link') {
    body = <JoinLinkCard />;
  } else if (selection.kind === 'asset') {
    // Keyed by asset: a different asset is a new card (its status Swap doesn't blur the previous asset's status over it).
    body = <AssetCard key={selection.id} assetId={selection.id} notice={created?.selection === selection ? created.message : undefined} />;
  } else if (selection.kind === 'fixture') {
    const fixture = data.fixtures.find((f) => f.id === selection.id);
    const slots = data.slots.filter((s) => s.fixtureId === selection.id);
    const occupied = occupiedSlotIds(data);
    body = (
      <section>
        <h2>{fixture?.label ?? 'Regał'}</h2>
        <ul className="side-panel__slots">
          {slots.map((slot) => {
            const { asset, returnedHere } = slotHolder(data, slot.id);
            return (
              <li key={slot.id}>
                <span className="side-panel__slot-label">{slot.label}</span>
                {asset ? (
                  <button type="button" onClick={() => select({ kind: 'asset', id: asset.id })}>
                    {asset.name} <StatusBadge status={asset.status} />
                  </button>
                ) : returnedHere ? (
                  <button type="button" onClick={() => select({ kind: 'asset', id: returnedHere.id })}>
                    {returnedHereText(returnedHere)}
                  </button>
                ) : (
                  <>
                    <span className="side-panel__slot-free">Wolne miejsce</span>
                    {/* Admin: add straight from the rack list (the small slot marker in the scene is easy to miss). */}
                    {isAdmin && !occupied.has(slot.id) && (
                      <button
                        type="button"
                        className="btn side-panel__slot-add"
                        aria-label={`Dodaj sprzęt w miejscu ${slot.label}`}
                        onClick={() => setAddToSlot(slot.id)}
                      >
                        + Dodaj
                      </button>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    );
  } else {
    const slot = data.slots.find((s) => s.id === selection.id);
    const { asset, returnedHere } = slot ? slotHolder(data, slot.id) : {};
    const holder = asset ?? returnedHere;
    const free = !!slot && !occupiedSlotIds(data).has(slot.id);
    let text = 'Wolne miejsce';
    if (asset) text = `Puste miejsce · przypisane: ${asset.name}`;
    else if (returnedHere) text = returnedHereText(returnedHere);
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
        {!isAdmin && slot && free && <p className="side-panel__hint side-panel__note">Sprzęt na regałach dodaje admin studia.</p>}
      </section>
    );
  }

  return (
    <>
      <div ref={revealRef} className="side-panel__reveal">{body}</div>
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
