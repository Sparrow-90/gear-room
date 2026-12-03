import type { LiveStatus } from '../store/useGearStore';

/** Realtime connection labels: the status dot's accessible name and the Profil button's hint. */
export const LIVE_LABEL: Record<Exclude<LiveStatus, 'off'>, string> = { live: 'Na żywo', connecting: 'Łączenie…', offline: 'Brak połączenia' };
