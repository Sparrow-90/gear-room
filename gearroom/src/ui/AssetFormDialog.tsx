import { useEffect, useId, useRef, useState, type FormEvent, type JSX } from 'react';
import { nextAssetCode } from '../domain/catalog';
import { CATEGORIES } from '../domain/categories';
import { CATEGORY_MOUNTS, slotAccepts, slotMount } from '../domain/mounts';
import { occupiedSlotIds } from '../domain/occupancy';
import type { Category, Fixture, GearState, Slot } from '../domain/types';
import { uuid } from '../lib/uuid';
import { errorMessage, useGearStore } from '../store/useGearStore';
import { createdToast, editedToast } from './toast/actionToasts';
import { toastScope } from './toast/toastStore';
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

/**
 * Free slots (of any kind), grouped by fixture (fixtures without a free slot are left out). `exceptAssetId`'s own slots
 * count as free. The form greys the ones that do not take the chosen category.
 */
function freeSlotGroups(data: GearState, exceptAssetId?: string): { fixture: Fixture; slots: Slot[] }[] {
  const occupied = occupiedSlotIds(data, exceptAssetId);
  return data.fixtures
    .map((fixture) => ({ fixture, slots: data.slots.filter((s) => s.fixtureId === fixture.id && !occupied.has(s.id)) }))
    .filter((g) => g.slots.length > 0);
}

/** Note shown when no free slot takes the chosen category. */
function noRoomNote(category: Category): string {
  const mounts = CATEGORY_MOUNTS[category];
  const what = mounts.includes('stand') ? 'box' : mounts.length === 1 && mounts[0] === 'hook' ? 'wieszak' : 'moduł';
  return `Brak wolnego miejsca dla tej kategorii. Dodaj ${what} w trybie budowy.`;
}

/**
 * Starting category of a new asset: the first one, or (opened from a slot) the first one whose main mount is that
 * slot's kind (a box opens as „Statyw”, a hook as „Statyw oświetleniowy”), else the first one the slot accepts.
 */
function initialCategory(data: GearState, presetSlotId?: string): Category {
  const mount = presetSlotId ? slotMount(data, presetSlotId) : undefined;
  if (!mount) return CATEGORIES[0].value;
  const found = CATEGORIES.find((c) => CATEGORY_MOUNTS[c.value][0] === mount) ?? CATEGORIES.find((c) => CATEGORY_MOUNTS[c.value].includes(mount));
  return found?.value ?? CATEGORIES[0].value;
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
  const [category, setCategory] = useState<Category>(() => editing?.category ?? initialCategory(data, presetSlotId));
  const [serial, setSerial] = useState(editing?.serial ?? '');
  const [slotId, setSlotId] = useState(() => {
    if (editing) return editing.homeSlotId ?? '';
    const category = initialCategory(data, presetSlotId);
    const free = freeSlotGroups(data).flatMap((g) => g.slots).filter((s) => slotAccepts(data, s.id, category));
    return free.find((s) => s.id === presetSlotId)?.id ?? free[0]?.id ?? '';
  });

  const { dialogProps, focusFirst, exit } = useModalDialog((close, via) => {
    // Mid-request a backdrop click does nothing (Anuluj is disabled too), so the success close and its message win.
    if (via === 'backdrop' && busyRef.current) return;
    close(onClose);
  });

  useEffect(() => {
    store().clearError();
  }, [store]);

  if (mode === 'edit' && !editing) return null;

  const groups = freeSlotGroups(data, editing?.id);
  const all = groups.flatMap((g) => g.slots);
  // Editing: while the category is unchanged the asset's own home slot counts as fitting (legacy items whose slot no
  // longer accepts the category stay renamable; the domain re-checks the slot only when slot or category changes).
  const fits = (s: Slot, c: Category) =>
    slotAccepts(data, s.id, c) || (editing !== undefined && s.id === editing.homeSlotId && c === editing.category);
  const fitting = all.filter((s) => fits(s, category));
  // If the chosen slot was taken meanwhile or does not take the chosen category, show and submit the same (first
  // fitting free) slot, never a hidden stale one. Slots that do not take the category are listed but greyed.
  const chosen = fitting.some((s) => s.id === slotId) ? slotId : (fitting[0]?.id ?? '');
  const noRoom = fitting.length === 0;
  // Opened from a slot: only the categories that slot takes. Editing: only the categories some free slot (own included)
  // takes, so a change of category can always move the asset. Otherwise every category is open.
  const presetSlot = !editing && presetSlotId ? data.slots.find((s) => s.id === presetSlotId) : undefined;
  const categoryGreyed = (c: Category) => (presetSlot ? !fits(presetSlot, c) : editing ? !all.some((s) => fits(s, c)) : false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busyRef.current || !name.trim() || !chosen) return;
    busyRef.current = true;
    setBusy(true);
    setAttempts((n) => n + 1);
    // A result that arrives after a sign-out must not toast in the next session.
    const say = toastScope();
    try {
      if (editing) {
        if (await store().updateAsset(editing.id, { name, category, serial, homeSlotId: chosen }, opId)) {
          say(editedToast(store().data, editing.id));
          exit(() => onDone('Zapisano zmiany.'));
        }
        return;
      }
      if (!(await store().createAsset({ name, category, serial, homeSlotId: chosen }, opId))) return;
      const created = store().data.events.find((ev) => ev.operationId === opId && ev.action === 'ASSET_CREATED');
      if (created?.assetId) store().select({ kind: 'asset', id: created.assetId });
      say(created?.assetId ? createdToast(store().data, created.assetId) : { text: 'Dodano ', strong: name.trim() });
      exit(() => onDone('Dodano sprzęt.'));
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
              {CATEGORIES.map((c) => <option key={c.value} value={c.value} disabled={categoryGreyed(c.value)}>{c.label}</option>)}
            </select>
          </label>
          <label className="action-dialog__field asset-form__field">
            Nr seryjny (opcjonalnie)
            <input type="text" autoComplete="off" value={serial} onChange={(e) => setSerial(e.target.value)} />
          </label>
          <label className="action-dialog__field asset-form__field">
            Miejsce
            <select value={chosen} disabled={noRoom} onChange={(e) => setSlotId(e.target.value)}>
              {noRoom && <option value="">—</option>}
              {groups.map((g) => (
                <optgroup key={g.fixture.id} label={g.fixture.label}>
                  {g.slots.map((s) => <option key={s.id} value={s.id} disabled={!fits(s, category)}>{s.label}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          {noRoom && <p className="asset-form__note">{noRoomNote(category)}</p>}

          {attempts > 0 && lastError && <p key={attempts} role="alert" className="action-dialog__error">{errorMessage[lastError]}</p>}

          <div className="action-dialog__actions">
            <button type="submit" className="btn btn--primary" disabled={busy || !name.trim() || noRoom}>
              {editing ? 'Zapisz zmiany' : 'Dodaj sprzęt'}
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => exit(onClose)}>Anuluj</button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
