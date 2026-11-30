import { selectAssetView } from '../domain/selectors';
import { useGearStore } from '../store/useGearStore';
import { StatusBadge } from './StatusBadge';

const CATEGORY_LABEL = { camera: 'Kamera', lens: 'Obiektyw', microphone: 'Mikrofon' } as const;

export function ListView() {
  const data = useGearStore((s) => s.data);
  const selection = useGearStore((s) => s.selection);
  const select = useGearStore((s) => s.select);

  return (
    <div className="list-view">
      <table className="list-table">
        <thead>
          <tr>
            <th>KOD</th>
            <th>NAZWA</th>
            <th className="list-table__opt">KATEGORIA</th>
            <th>SLOT</th>
            <th>STATUS</th>
            <th className="list-table__opt">TRZYMA</th>
          </tr>
        </thead>
        <tbody>
          {data.assets.map((a) => {
            const v = selectAssetView(data, a.id);
            const pick = () => select({ kind: 'asset', id: a.id });
            return (
              <tr
                key={a.id}
                tabIndex={0}
                aria-current={selection?.kind === 'asset' && selection.id === a.id ? 'true' : undefined}
                onClick={pick}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') pick();
                }}
              >
                <td>{a.assetCode}</td>
                <td className="list-table__name">{a.name}</td>
                <td className="list-table__opt">{CATEGORY_LABEL[a.category]}</td>
                <td>{v?.homeSlot.label ?? '—'}</td>
                <td><StatusBadge status={a.status} /></td>
                <td className="list-table__opt">{v?.borrower?.name ?? '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
