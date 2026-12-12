import { useRef } from 'react';
import { useGearStore } from '../store/useGearStore';
import { Avatar } from './Avatar';
import { actorName } from './actorName';
import { byTimeDesc } from './compareTime';
import { noteEventLabel } from './eventLabels';
import { EventNote } from './EventNote';
import { formatTime } from './formatTime';
import { ListMotion } from './motion/ListMotion';

export function ActivityLog() {
  const data = useGearStore((s) => s.data);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const events = [...data.events].sort(byTimeDesc);
  const root = useRef<HTMLDivElement>(null);

  return (
    <ListMotion rootRef={root} items={events} currentUserId={currentUserId}>
    <div className="activity" ref={root}>
      <h2>AKTYWNOŚĆ</h2>
      {events.length === 0 ? (
        <p className="activity__empty">Brak zdarzeń. Pobierz coś z półki.</p>
      ) : (
        <ul>
          {events.map((e) => {
            const actor = actorName(data, e.actorId);
            const code = data.assets.find((a) => a.id === e.assetId)?.assetCode ?? '—';
            return (
              <li key={e.id} data-motion-id={e.id}>
                <Avatar id={e.actorId} name={actor} size={24} avatarKey={data.users.find((u) => u.id === e.actorId)?.avatarKey} />
                <div className="activity__body">
                  <span>{`${formatTime(e.occurredAt)} · ${actor} · ${noteEventLabel(e)} · ${code}`}</span>
                  <EventNote event={e} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
    </ListMotion>
  );
}
