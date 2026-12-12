import { useId } from 'react';
import { useAuthStore } from '../auth/useAuthStore';
import { useGearStore } from '../store/useGearStore';
import { Avatar } from './Avatar';
import { requestCardFocus } from './cardFocus';
import { formatAgo, formatRelative, formatSince, formatTime } from './formatTime';
import { GearThumb } from './GearThumb';
import { LIVE_LABEL } from './liveLabels';
import { plural } from './team/teamFormat';
import { useNow } from './useNow';
import { eventSentence, gearHolders, recentEvents, stockCounts, type GearHolder } from './stockOverview';
import './shared.css';
import './WarehouseOverview.css';

/** Thumbnails shown per holder before „+N”. */
const MAX_THUMBS = 3;

/**
 * „Stan magazynu”: the side panel with nothing selected (outside ZESPÓŁ). Counts of gear in use and a meter, who holds
 * gear now, the latest events. Rows open what they name: a person's team card (online) or their gear, an event's gear.
 */
export function WarehouseOverview() {
  const data = useGearStore((s) => s.data);
  const mode = useGearStore((s) => s.mode);
  const live = useGearStore((s) => s.live);
  const view = useGearStore((s) => s.view);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const org = useAuthStore((s) => s.membership?.workspaceName ?? '');
  const now = useNow();
  const titleId = useId();
  const isAdmin = data.users.find((u) => u.id === currentUserId)?.role === 'admin';

  const counts = stockCounts(data);
  const holders = gearHolders(data);
  const events = recentEvents(data);
  const online = mode === 'online';

  // The row goes away with the overview: the opened card takes focus (its heading), not <body>.
  const openAsset = (assetId: string) => {
    requestCardFocus(`asset:${assetId}`);
    useGearStore.getState().focusAsset(assetId);
  };
  const openHolder = (h: GearHolder) => {
    const store = useGearStore.getState();
    // A person's card lives in ZESPÓŁ (online only; PersonCard focuses its heading on open); otherwise show the gear
    // they have held the longest.
    if (online && h.known && h.userId) {
      store.setView('team');
      store.select({ kind: 'member', id: h.userId });
    } else {
      openAsset(h.items[0].assetId);
    }
  };

  return (
    <section className="overview" aria-labelledby={titleId}>
      <header className="overview__head">
        <h2 id={titleId} className="overview__title">Stan magazynu</h2>
        {online && (org || live !== 'off') && (
          <span className="overview__where">
            {org}
            {org && live !== 'off' && ' · '}
            {live !== 'off' && (
              <span className="overview__live">
                <i className="overview__live-dot" data-live={live} aria-hidden="true" />
                {LIVE_LABEL[live].toLocaleLowerCase('pl-PL')}
              </span>
            )}
          </span>
        )}
      </header>

      {counts.total === 0 ? (
        <div className="overview__empty">
          <p><b>Magazyn jest pusty.</b></p>
          {isAdmin ? (
            <>
              <p>Dodaj pierwszy sprzęt na liście („+ Dodaj sprzęt”) albo kliknij wolne miejsce na regale w scenie. Regały ustawisz w trybie budowy.</p>
              {view !== 'list' && (
                <button type="button" className="btn btn--primary overview__cta" onClick={() => useGearStore.getState().setView('list')}>
                  Przejdź do listy
                </button>
              )}
            </>
          ) : (
            <p>Sprzęt dodaje administrator studia. Gdy się pojawi, zobaczysz tu jego stan.</p>
          )}
        </div>
      ) : (
        <>
          <div>
            <dl className="overview__stats">
              <div className="overview__stat"><dt>dostępne</dt><dd>{counts.available}</dd></div>
              <div className="overview__stat"><dt>pobrane</dt><dd>{counts.out}</dd></div>
              <div className="overview__stat" data-warn={counts.attention > 0 || undefined}><dt>wymaga uwagi</dt><dd>{counts.attention}</dd></div>
            </dl>
            <div className="overview__meter" aria-hidden="true">
              <i data-part="available" style={{ flexGrow: counts.available }} />
              <i data-part="out" style={{ flexGrow: counts.out }} />
              <i data-part="attention" style={{ flexGrow: counts.attention }} />
            </div>
          </div>

          <section className="overview__block">
            <h3 className="overview__label">Kto ma sprzęt</h3>
            {holders.length === 0 ? (
              <p className="overview__calm">Cały sprzęt jest na miejscu.</p>
            ) : (
              <ul className="overview__who">
                {holders.map((h) => {
                  const more = h.items.length - MAX_THUMBS;
                  const since = formatSince(h.since, now);
                  const count = `${h.items.length} ${plural(h.items.length, 'sztuka', 'sztuki', 'sztuk')}`;
                  return (
                    <li key={h.userId ?? ''}>
                      <button type="button" className="overview__row" aria-label={`${h.name}, ${count}, ${since}`} onClick={() => openHolder(h)}>
                        <Avatar id={h.userId} name={h.name} size={32} avatarKey={h.avatarKey} />
                        <b className="overview__name">{h.name}</b>
                        <span className="overview__thumbs" aria-hidden="true">
                          {h.items.slice(0, MAX_THUMBS).map((i) => <GearThumb key={i.assetId} category={i.category} size={30} round />)}
                          {more > 0 && <span className="overview__more">+{more}</span>}
                        </span>
                        <em className="overview__since">{since}</em>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="overview__block">
            <h3 className="overview__label">Ostatnio</h3>
            {events.length === 0 ? (
              <p className="overview__calm">Brak zdarzeń.</p>
            ) : (
              <ul className="overview__events">
                {events.map((e) => {
                  const s = eventSentence(data, e);
                  const text = `${s.actor} · ${s.what}${s.assetName ? ` · ${s.assetName}` : ''}`;
                  const line = (
                    <>
                      <span className="overview__line"><b>{s.actor}</b>{` · ${s.what}`}{s.assetName && ` · ${s.assetName}`}</span>
                      <time dateTime={e.occurredAt} title={formatTime(e.occurredAt)}>{formatRelative(e.occurredAt, now)}</time>
                    </>
                  );
                  const assetId = s.assetId;
                  return (
                    <li key={e.id}>
                      {assetId ? (
                        <button type="button" className="overview__ev" aria-label={`${text}, ${formatAgo(e.occurredAt, now)}`} onClick={() => openAsset(assetId)}>{line}</button>
                      ) : (
                        <div className="overview__ev">{line}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </section>
  );
}
