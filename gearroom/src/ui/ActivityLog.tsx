import type { EventAction } from '../domain/types';
import { useGearStore } from '../store/useGearStore';
import { formatTime } from './formatTime';

const ACTION_LABEL: Record<EventAction, string> = {
  CHECKOUT: 'Pobranie',
  RETURN: 'Zwrot',
  ISSUE_REPORTED: 'Zgłoszenie usterki',
  ISSUE_RESOLVED: 'Zamknięcie zgłoszenia',
  LAYOUT_SAVED: 'Zapis układu',
  ASSET_CREATED: 'Dodanie sprzętu',
  ASSET_UPDATED: 'Edycja sprzętu',
  ASSET_ARCHIVED: 'Wycofanie z użytku',
};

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
            const actor = data.users.find((u) => u.id === e.actorId)?.name ?? e.actorId;
            const code = data.assets.find((a) => a.id === e.assetId)?.assetCode ?? '—';
            return <li key={e.id}>{`${formatTime(e.occurredAt)} · ${actor} · ${ACTION_LABEL[e.action]} · ${code}`}</li>;
          })}
        </ul>
      )}
    </div>
  );
}
