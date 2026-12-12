import type { ActivityEvent, Category, GearState } from '../domain/types';
import { actorName } from './actorName';
import { byTimeDesc, compareIso } from './compareTime';
import { noteEventLabel } from './eventLabels';

/** Gear in use (archived left out): how much is available, out, waiting for attention, and all of it. */
export interface StockCounts { available: number; out: number; attention: number; total: number }

export function stockCounts(data: Pick<GearState, 'assets'>): StockCounts {
  const c: StockCounts = { available: 0, out: 0, attention: 0, total: 0 };
  for (const a of data.assets) {
    if (a.status === 'ARCHIVED') continue;
    c.total++;
    if (a.status === 'AVAILABLE') c.available++;
    else if (a.status === 'CHECKED_OUT') c.out++;
    else c.attention++;
  }
  return c;
}

/**
 * A person holding gear now. `userId` is null for a deleted account; `known` is false for a deleted account or a former
 * member (no team card to open). `items`: their gear, the longest-held first; `since`: the oldest checkout.
 */
export interface GearHolder {
  userId: string | null;
  name: string;
  avatarKey?: string;
  known: boolean;
  since: string;
  items: { assetId: string; category: Category }[];
}

/**
 * Everyone with an active loan of gear in use, the longest-held first. Unlike `teamOf` it keeps deleted and former
 * people too, so the items add up to the „pobrane” count. Loans are grouped by `borrowerId`: every deleted account
 * (`borrowerId = null`, the id is gone) falls into one shared „Usunięty użytkownik” row; each former member (an id no
 * longer in `users`) keeps a row of their own.
 */
export function gearHolders(data: GearState): GearHolder[] {
  const byPerson = new Map<string, { userId: string | null; loans: { assetId: string; category: Category; since: string }[] }>();
  for (const l of data.loans) {
    if (l.returnedAt) continue;
    const asset = data.assets.find((a) => a.id === l.assetId);
    if (!asset || asset.status === 'ARCHIVED') continue;
    const key = l.borrowerId ?? '';
    const entry = byPerson.get(key) ?? { userId: l.borrowerId, loans: [] };
    entry.loans.push({ assetId: asset.id, category: asset.category, since: l.checkedOutAt });
    byPerson.set(key, entry);
  }
  return [...byPerson.values()]
    .map(({ userId, loans }) => {
      loans.sort((a, b) => compareIso(a.since, b.since));
      const user = userId == null ? undefined : data.users.find((u) => u.id === userId);
      return {
        userId,
        name: actorName(data, userId),
        ...(user?.avatarKey ? { avatarKey: user.avatarKey } : {}),
        known: !!user,
        since: loans[0].since,
        items: loans.map(({ assetId, category }) => ({ assetId, category })),
      };
    })
    .sort((a, b) => compareIso(a.since, b.since) || a.name.localeCompare(b.name, 'pl'));
}

/** The newest events first, at most `n`. */
export function recentEvents(data: Pick<GearState, 'events'>, n = 5): ActivityEvent[] {
  return [...data.events].sort(byTimeDesc).slice(0, n);
}

/**
 * An event as a short line: who, what (the event's noun, as in the activity log: „pobranie”, „zwrot”), which gear.
 * Polish past-tense verbs carry the person's gender (pobrał / pobrała), which the app does not know, so the line uses
 * the gender-neutral noun instead of a verb. `assetId`/`assetName` only for gear that still exists.
 */
export function eventSentence(data: GearState, e: ActivityEvent): { actor: string; what: string; assetName?: string; assetId?: string } {
  const label = noteEventLabel(e);
  const what = label.charAt(0).toLocaleLowerCase('pl-PL') + label.slice(1);
  const asset = e.assetId ? data.assets.find((a) => a.id === e.assetId) : undefined;
  return { actor: actorName(data, e.actorId), what, ...(asset ? { assetName: asset.name, assetId: asset.id } : {}) };
}
