import { useEffect, useId, useRef, useState, type FormEvent, type JSX } from 'react';
import { nextAssetCode } from '../domain/catalog';
import { CATEGORIES } from '../domain/categories';
import { occupiedSlotIds } from '../domain/occupancy';
import type { Category, Fixture, GearState, Slot } from '../domain/types';
import { uuid } from '../lib/uuid';
import { errorMessage, useGearStore } from '../store/useGearStore';
import { useModalDialog } from './useModalDialog';
import './shared.css';
import './ActionDialog.css';
import './AssetFormDialog.css';

export interface AssetFormDialogProps {
  mode: 'create' | 'edit' | null;
  assetId?: string;
  presetSlotId?: string;
  onClose(): void;
  onDone(message: string): void;
}

/** Free slots grouped by fixture (fixtures without a free slot are left out). `exceptAssetId`'s own slots count as free. */
function freeSlotGroups(data: GearState, exceptAssetId?: string): { fixture: Fixture; slots: Slot[] }[] {
  const occupied = occupiedSlotIds(data, exceptAssetId);
  return data.fixtures
    .map((fixture) => ({ fixture, slots: data.slots.filter((s) => s.fixtureId === fixture.id && !occupied.has(s.id)) }))
    .filter((g) => g.slots.length > 0);
}

/** Catalog form „NOWY SPRZĘT” / „EDYCJA SPRZĘTU” (admin). `mode === null` means closed. */
export function AssetFormDialog(props: AssetFormDialogProps): JSX.Element | null {
  if (props.mode === null) return null;
  // Remount per opening target so the form starts clean with a fresh operationId.
  return <OpenForm key={`${props.mode}:${props.assetId ?? ''}:${props.presetSlotId ?? ''}`} {...props} mode={props.mode} />;
}

function OpenForm({ mode, assetId, presetSlotId, onClose, onDone }: AssetFormDialogProps & { mode: 'create' | 'edit' }) {
  const data = useGearStore((s) => s.data);
  const lastError = useGearStore((s) => s.lastError);
  const online = useGearStore((s) => s.mode === 'online');
  const store = useGearStore.getState;
  const titleId = useId();
  const editing = mode === 'edit' ? data.assets.find((a) => a.id === assetId) : undefined;

  const [opId] = useState(uuid);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  // The store error is global; only show it once this dialog has submitted, never a stale one on open.
  const [attempts, setAttempts] = useState(0);
  const [name, setName] = useState(editing?.name ?? '');
  const [category, setCategory] = useState<Category>(editing?.category ?? CATEGORIES[0].value);
  const [serial, setSerial] = useState(editing?.serial ?? '');
  const [slotId, setSlotId] = useState(() => {
    if (editing) return editing.homeSlotId ?? '';
    const free = freeSlotGroups(data).flatMap((g) => g.slots);
    return free.find((s) => s.id === presetSlotId)?.id ?? free[0]?.id ?? '';
  });

  const { dialogProps, focusFirst } = useModalDialog(onClose);

  useEffect(() => {
    store().clearError();
  }, [store]);

  if (mode === 'edit' && !editing) return null;

  const groups = freeSlotGroups(data, editing?.id);
  const free = groups.flatMap((g) => g.slots);
  // If the chosen slot was taken meanwhile, show and submit the same (first free) slot, never a hidden stale one.
  const chosen = free.some((s) => s.id === slotId) ? slotId : (free[0]?.id ?? '');
  const noRoom = free.length === 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busyRef.current || !name.trim() || !chosen) return;
    busyRef.current = true;
    setBusy(true);
    setAttempts((n) => n + 1);
    try {
      if (editing) {
        if (await store().updateAsset(editing.id, { name, category, serial, homeSlotId: chosen }, opId)) onDone('Zapisano zmiany.');
        return;
      }
      if (!(await store().createAsset({ name, category, serial, homeSlotId: chosen }, opId))) return;
      const created = store().data.events.find((ev) => ev.operationId === opId && ev.action === 'ASSET_CREATED');
      if (created?.assetId) store().select({ kind: 'asset', id: created.assetId });
      onDone('Dodano sprzęt.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <dialog {...dialogProps} className="action-dialog" aria-labelledby={titleId}>
      <form className="action-dialog__inner" onSubmit={(e) => void submit(e)}>
        <header className="action-dialog__head">
          <h2 id={titleId} className="action-dialog__title">{editing ? 'EDYCJA SPRZĘTU' : 'NOWY SPRZĘT'}</h2>
          <span className="action-dialog__code">{editing ? editing.assetCode : online ? '—' : nextAssetCode(data)}</span>
        </header>

        <div className="action-dialog__body">
          <label className="action-dialog__field asset-form__field">
            Nazwa
            <input ref={focusFirst} type="text" aria-required="true" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="action-dialog__field asset-form__field">
            Rodzaj
            <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
              {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </label>
          <label className="action-dialog__field asset-form__field">
            Nr seryjny (opcjonalnie)
            <input type="text" autoComplete="off" value={serial} onChange={(e) => setSerial(e.target.value)} />
          </label>
          <label className="action-dialog__field asset-form__field">
            Miejsce
            <select value={chosen} disabled={noRoom} onChange={(e) => setSlotId(e.target.value)}>
              {groups.map((g) => (
                <optgroup key={g.fixture.id} label={g.fixture.label}>
                  {g.slots.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          {noRoom && <p className="asset-form__note">Brak wolnych miejsc — dodaj moduł w trybie budowy</p>}

          {attempts > 0 && lastError && <p key={attempts} role="alert" className="action-dialog__error">{errorMessage[lastError]}</p>}

          <div className="action-dialog__actions">
            <button type="submit" className="btn btn--primary" disabled={busy || !name.trim() || noRoom}>
              {editing ? 'Zapisz zmiany' : 'Dodaj sprzęt'}
            </button>
            <button type="button" className="btn" disabled={busy} onClick={onClose}>Anuluj</button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
