import { useRef, useState } from 'react';
import { groupByCategory } from '../domain/groupByCategory';
import { selectAssetView } from '../domain/selectors';
import { useGearStore } from '../store/useGearStore';
import { actorName } from './actorName';
import { AssetFormDialog } from './AssetFormDialog';
import { GearThumb } from './GearThumb';
import { ListMotion } from './motion/ListMotion';
import { StatusBadge } from './StatusBadge';
import './shared.css';
import { noBreakHyphen } from './displayName';

export function ListView() {
  const data = useGearStore((s) => s.data);
  const selection = useGearStore((s) => s.selection);
  const select = useGearStore((s) => s.select);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const isAdmin = data.users.find((u) => u.id === currentUserId)?.role === 'admin';
  const [showArchived, setShowArchived] = useState(false);
  const [adding, setAdding] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const assets = showArchived ? data.assets : data.assets.filter((a) => a.status !== 'ARCHIVED');
  const groups = groupByCategory(assets);
  // New assets come in; all assets count (not just the shown ones), so „Pokaż wycofane” moves nothing.
  const tableRef = useRef<HTMLTableElement>(null);

  return (
    <div className="list-view">
      <div className="list-view__bar">
        {isAdmin && (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              setSuccess(null);
              setAdding(true);
            }}
          >
            + DODAJ SPRZĘT
          </button>
        )}
        <label className="list-view__toggle">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          Pokaż wycofane
        </label>
        {success && <p className="list-view__msg" role="status">{success}</p>}
      </div>
      <ListMotion rootRef={tableRef} items={data.assets}>
      <table className="list-table" ref={tableRef}>
        <thead>
          <tr>
            <th>SPRZĘT</th>
            <th className="list-table__opt">KOD</th>
            <th>MIEJSCE</th>
            <th>STATUS</th>
            <th className="list-table__opt">TRZYMA</th>
          </tr>
        </thead>
        {groups.map((g) => (
          <tbody key={g.category}>
            <tr className="list-table__group">
              <th colSpan={5} scope="rowgroup">
                {g.label}
                <span className="visually-hidden">{`, sztuk: ${g.items.length}`}</span>
                <span className="list-table__count" aria-hidden="true">{g.items.length}</span>
              </th>
            </tr>
            {g.items.map((a) => {
              const v = selectAssetView(data, a.id);
              const pick = () => select({ kind: 'asset', id: a.id });
              return (
                <tr
                  key={a.id}
                  data-motion-id={a.id}
                  tabIndex={0}
                  aria-current={selection?.kind === 'asset' && selection.id === a.id ? 'true' : undefined}
                  onClick={pick}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') pick();
                  }}
                >
                  <td className="list-table__name">
                    <span className="list-table__item">
                      <GearThumb category={a.category} size={36} />
                      <span>{noBreakHyphen(a.name)}</span>
                    </span>
                  </td>
                  <td className="list-table__opt list-table__code">{a.assetCode}</td>
                  <td>{v?.homeSlot?.label ?? '—'}</td>
                  <td><StatusBadge status={a.status} /></td>
                  <td className="list-table__opt">{v?.loan ? actorName(data, v.loan.borrowerId) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
      </ListMotion>
      <AssetFormDialog
        mode={adding ? 'create' : null}
        onClose={() => {
          // A failed create's error must not stay behind for the selected asset's card.
          useGearStore.getState().clearError();
          setAdding(false);
        }}
        onDone={(message) => {
          setAdding(false);
          setSuccess(message);
        }}
      />
    </div>
  );
}
