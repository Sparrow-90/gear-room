import { useGearStore } from '../store/useGearStore';
import { Avatar } from './Avatar';
import { actorName } from './actorName';
import { ACTION_LABEL } from './eventLabels';
import { formatTime } from './formatTime';

export function ActivityLog() {
  const data = useGearStore((s) => s.data);
  const events = [...data.events].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

  return (
    <div className="activity">
      <h2>AKTYWNOŚĆ</h2>
      {events.length === 0 ? (
        <p className="activity__empty">Brak zdarzeń. Pobierz coś z półki.</p>
      ) : (
        <ul>
          {events.map((e) => {
            const actor = actorName(data, e.actorId);
            const code = data.assets.find((a) => a.id === e.assetId)?.assetCode ?? '—';
            return (
              <li key={e.id}>
                <Avatar id={e.actorId} name={actor} size={24} avatarKey={data.users.find((u) => u.id === e.actorId)?.avatarKey} />
                <span>{`${formatTime(e.occurredAt)} · ${actor} · ${ACTION_LABEL[e.action]} · ${code}`}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
