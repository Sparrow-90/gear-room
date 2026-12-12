import { useId, useRef, useState, type ReactNode } from 'react';
import type { ActivityEvent } from '../domain/types';
import { useGearStore } from '../store/useGearStore';
import { activityDays, eventTime, type FeedItem } from './activityFeed';
import { Avatar } from './Avatar';
import { requestCardFocus } from './cardFocus';
import { byTimeDesc } from './compareTime';
import { EventNote } from './EventNote';
import { formatTime } from './formatTime';
import { ListMotion } from './motion/ListMotion';
import { eventSentence } from './stockOverview';
import { useNow } from './useNow';
import './ActivityLog.css';

/** The row goes nowhere, the card opens in the panel / sheet: it takes focus (its heading), as in „Stan magazynu”. */
const openAsset = (assetId: string) => {
  requestCardFocus(`asset:${assetId}`);
  useGearStore.getState().focusAsset(assetId);
};

/**
 * AKTYWNOŚĆ: events newest first, grouped by local day („Dziś”, „Wczoraj”, „5 grudnia”), each a sentence with neutral
 * nouns („Albert · pobranie · Sony FX3”: the app does not know anyone's gender, so no „pobrał/pobrała”). Runs of the
 * same event by one person fold into one row („12 szt.”, expandable). A row naming existing gear opens its card.
 */
export function ActivityLog() {
  const data = useGearStore((s) => s.data);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const now = useNow();
  const events = [...data.events].sort(byTimeDesc);
  const days = activityDays(events, now);
  const root = useRef<HTMLDivElement>(null);

  return (
    <ListMotion rootRef={root} items={events} currentUserId={currentUserId}>
    <div className="activity" ref={root}>
      <h2>AKTYWNOŚĆ</h2>
      {events.length === 0 ? (
        <p className="activity__empty">Brak zdarzeń. Pobierz coś z półki.</p>
      ) : (
        days.map((day) => (
          <section key={day.key} className="activity__day" aria-label={day.label}>
            <h3 className="activity__day-head">{day.label}</h3>
            <ul className="activity__list">
              {day.items.map((item) =>
                item.kind === 'run'
                  ? <RunRow key={item.key} item={item} now={now} />
                  : <EventRow key={item.key} event={item.newest} now={now} />,
              )}
            </ul>
          </section>
        ))
      )}
    </div>
    </ListMotion>
  );
}

function Time({ iso, now }: { iso: string; now: Date }) {
  const full = formatTime(iso);
  return (
    <time className="activity__time" dateTime={iso} title={full}>
      {eventTime(iso, now)}
      <span className="visually-hidden">{`, ${full}`}</span>
    </time>
  );
}

function Who({ event }: { event: ActivityEvent }) {
  const data = useGearStore((s) => s.data);
  const name = eventSentence(data, event).actor;
  return <Avatar id={event.actorId} name={name} size={32} avatarKey={data.users.find((u) => u.id === event.actorId)?.avatarKey} />;
}

function EventRow({ event, now }: { event: ActivityEvent; now: Date }) {
  const data = useGearStore((s) => s.data);
  const s = eventSentence(data, event);
  const code = s.assetId ? data.assets.find((a) => a.id === s.assetId)?.assetCode : undefined;
  const body: ReactNode = (
    <>
      <Who event={event} />
      <span className="activity__body">
        <span className="activity__line">
          <b>{s.actor}</b>{` · ${s.what}`}
          {s.assetName && <>{' · '}<b>{s.assetName}</b></>}
          {code && <>{' '}<small className="activity__code">{code}</small></>}
        </span>
        <EventNote event={event} />
      </span>
      <Time iso={event.occurredAt} now={now} />
    </>
  );
  const assetId = s.assetId;
  return (
    <li className="activity__item" data-motion-id={event.id}>
      {assetId ? (
        <button type="button" className="activity__row" onClick={() => openAsset(assetId)}>{body}</button>
      ) : (
        <div className="activity__row">{body}</div>
      )}
    </li>
  );
}

/** A folded run: „Mateusz · dodanie sprzętu · 12 szt.” and „pokaż”, which lists the gear (each opens its card). */
function RunRow({ item, now }: { item: FeedItem; now: Date }) {
  const data = useGearStore((s) => s.data);
  const [open, setOpen] = useState(false);
  const listId = useId();
  const s = eventSentence(data, item.newest);
  return (
    // The newest id: an event joining the run plays as a new entry (and flashes when it is someone else's).
    <li className="activity__item" data-motion-id={item.newest.id}>
      <div className="activity__row">
        <Who event={item.newest} />
        <div className="activity__body">
          <span className="activity__line">
            <b>{s.actor}</b>{` · ${s.what} · ${item.events.length} szt. `}
            <button
              type="button"
              className="activity__more"
              aria-expanded={open}
              aria-controls={listId}
              aria-label={`${open ? 'ukryj' : 'pokaż'}: ${s.what}, ${item.events.length} szt.`}
              onClick={() => setOpen((o) => !o)}
            >
              {open ? 'ukryj' : 'pokaż'}
            </button>
          </span>
          <ul id={listId} className="activity__run" hidden={!open}>
            {item.events.map((e) => <RunEntry key={e.id} event={e} />)}
          </ul>
        </div>
        <Time iso={item.newest.occurredAt} now={now} />
      </div>
    </li>
  );
}

function RunEntry({ event }: { event: ActivityEvent }) {
  const data = useGearStore((s) => s.data);
  const s = eventSentence(data, event);
  const code = s.assetId ? data.assets.find((a) => a.id === s.assetId)?.assetCode : undefined;
  const assetId = s.assetId;
  // Gear deleted since: the run still counts it, so it keeps a line.
  if (!assetId) return <li className="activity__run-entry activity__run-entry--gone">usunięty sprzęt</li>;
  return (
    <li>
      <button type="button" className="activity__run-entry" onClick={() => openAsset(assetId)}>
        <b>{s.assetName}</b>
        {code && <>{' '}<small className="activity__code">{code}</small></>}
      </button>
    </li>
  );
}
