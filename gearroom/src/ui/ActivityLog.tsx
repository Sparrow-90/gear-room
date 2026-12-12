import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ActivityEvent, Asset, User } from '../domain/types';
import { useGearStore } from '../store/useGearStore';
import { activityDays, eventTime, localDayKey, type FeedItem } from './activityFeed';
import { DELETED_USER, FORMER_MEMBER } from './actorName';
import { Avatar } from './Avatar';
import { requestCardFocus } from './cardFocus';
import { byTimeDesc } from './compareTime';
import { noteEventLabel } from './eventLabels';
import { EventNote } from './EventNote';
import { formatTime } from './formatTime';
import { ListMotion } from './motion/ListMotion';
import { useNow } from './useNow';
import './ActivityLog.css';

/** The row goes nowhere, the card opens in the panel / sheet: it takes focus (its heading), as in „Stan magazynu”. */
const openAsset = (assetId: string) => {
  requestCardFocus(`asset:${assetId}`);
  useGearStore.getState().focusAsset(assetId);
};

/** Assets and people by id: one lookup per row instead of a scan of the arrays. */
interface Lookup { assets: Map<string, Asset>; users: Map<string, User> }

/**
 * An event as the parts of its sentence: who (as `actorName`), what (the event's noun, as `eventSentence`: no
 * gendered verbs) and the gear, when it still exists.
 */
interface Sentence { actor: string; avatarKey?: string; what: string; asset?: Asset }

function sentenceOf(e: ActivityEvent, lk: Lookup): Sentence {
  const user = e.actorId == null ? undefined : lk.users.get(e.actorId);
  const label = noteEventLabel(e);
  return {
    actor: e.actorId == null ? DELETED_USER : user?.name ?? FORMER_MEMBER,
    ...(user?.avatarKey ? { avatarKey: user.avatarKey } : {}),
    what: label.charAt(0).toLocaleLowerCase('pl-PL') + label.slice(1),
    ...(e.assetId && lk.assets.has(e.assetId) ? { asset: lk.assets.get(e.assetId) } : {}),
  };
}

/**
 * AKTYWNOŚĆ: events newest first, grouped by local day („Dziś”, „Wczoraj”, „5 grudnia”), each a sentence with neutral
 * nouns („Albert · pobranie · Sony FX3”: the app does not know anyone's gender, so no „pobrał/pobrała”). Runs of the
 * same event by one person fold into one row („12 szt.”, expandable). A row naming existing gear opens its card.
 */
export function ActivityLog() {
  const data = useGearStore((s) => s.data);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const now = useNow();
  const events = useMemo(() => [...data.events].sort(byTimeDesc), [data.events]);
  // Regrouped when the events change or the day turns (labels „Dziś”/„Wczoraj”), not on every minute tick.
  const today = localDayKey(now);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `today` stands for `now` here on purpose
  const days = useMemo(() => activityDays(events, now), [events, today]);
  const lookup = useMemo<Lookup>(
    () => ({ assets: new Map(data.assets.map((a) => [a.id, a])), users: new Map(data.users.map((u) => [u.id, u])) }),
    [data.assets, data.users],
  );
  const root = useRef<HTMLDivElement>(null);

  return (
    <ListMotion rootRef={root} items={events} currentUserId={currentUserId}>
    <div className="activity" ref={root}>
      <h2>AKTYWNOŚĆ</h2>
      {events.length === 0 ? (
        <p className="activity__empty">Brak zdarzeń. Pobierz coś z półki.</p>
      ) : (
        days.map((day) => (
          // No aria-label: a named <section> is a landmark, one per day would crowd the landmark list.
          <section key={day.key} className="activity__day">
            <h3 className="activity__day-head">{day.label}</h3>
            <ul className="activity__list">
              {day.items.map((item) =>
                item.kind === 'run'
                  ? <RunRow key={item.key} item={item} now={now} lookup={lookup} />
                  : <EventRow key={item.key} event={item.newest} now={now} lookup={lookup} />,
              )}
            </ul>
          </section>
        ))
      )}
    </div>
    </ListMotion>
  );
}

/** Relative today, the clock time before; the full date in the title and for screen readers. None when unreadable. */
function Time({ iso, now }: { iso: string; now: Date }) {
  if (Number.isNaN(Date.parse(iso))) return null;
  const full = formatTime(iso);
  return (
    <time className="activity__time" dateTime={iso} title={full}>
      {eventTime(iso, now)}
      <span className="visually-hidden">{`, ${full}`}</span>
    </time>
  );
}

function EventRow({ event, now, lookup }: { event: ActivityEvent; now: Date; lookup: Lookup }) {
  const s = sentenceOf(event, lookup);
  const asset = s.asset;
  const body: ReactNode = (
    <>
      <Avatar id={event.actorId} name={s.actor} size={32} avatarKey={s.avatarKey} />
      <span className="activity__body">
        <span className="activity__line">
          <b>{s.actor}</b>{` · ${s.what}`}
          {asset && <>{' · '}<b>{asset.name}</b>{' '}<small className="activity__code">{asset.assetCode}</small></>}
        </span>
        <EventNote event={event} />
      </span>
      <Time iso={event.occurredAt} now={now} />
    </>
  );
  return (
    <li className="activity__item" data-motion-id={event.id}>
      {asset ? (
        <button type="button" className="activity__row" onClick={() => openAsset(asset.id)}>{body}</button>
      ) : (
        <div className="activity__row">{body}</div>
      )}
    </li>
  );
}

/**
 * A folded run: „Mateusz · dodanie sprzętu · 12 szt.” and „lista”, which lists the gear (each opens its card). The
 * toggle's name is constant and names the run; aria-expanded alone says whether the list is open.
 */
function RunRow({ item, now, lookup }: { item: FeedItem; now: Date; lookup: Lookup }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const s = sentenceOf(item.newest, lookup);
  const count = `${item.events.length} szt.`;
  return (
    // The newest id: an event joining the run plays as a new entry (and flashes when it is someone else's).
    <li className="activity__item" data-motion-id={item.newest.id}>
      <div className="activity__row">
        <Avatar id={item.newest.actorId} name={s.actor} size={32} avatarKey={s.avatarKey} />
        <div className="activity__body">
          <span className="activity__line">
            <b>{s.actor}</b>{` · ${s.what} · ${count} `}
            <button
              type="button"
              className="activity__more"
              aria-expanded={open}
              aria-controls={listId}
              aria-label={`lista: ${s.actor} · ${s.what}, ${count}`}
              onClick={() => setOpen((o) => !o)}
            >
              lista<span className="activity__more-icon" aria-hidden="true">▾</span>
            </button>
          </span>
          {/* Always in the DOM (aria-controls points at it); the entries only while open. */}
          <ul id={listId} className="activity__run" hidden={!open}>
            {open && item.events.map((e) => <RunEntry key={e.id} event={e} lookup={lookup} />)}
          </ul>
        </div>
        <Time iso={item.newest.occurredAt} now={now} />
      </div>
    </li>
  );
}

function RunEntry({ event, lookup }: { event: ActivityEvent; lookup: Lookup }) {
  const asset = event.assetId ? lookup.assets.get(event.assetId) : undefined;
  // Gear deleted since: the run still counts it, so it keeps a line.
  if (!asset) return <li className="activity__run-entry activity__run-entry--gone">usunięty sprzęt</li>;
  return (
    <li>
      <button type="button" className="activity__run-entry" onClick={() => openAsset(asset.id)}>
        <b>{asset.name}</b>{' '}<small className="activity__code">{asset.assetCode}</small>
      </button>
    </li>
  );
}
