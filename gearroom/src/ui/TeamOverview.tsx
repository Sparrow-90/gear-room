import { useAuthStore } from '../auth/useAuthStore';
import { useGearStore } from '../store/useGearStore';
import { requestCardFocus } from './cardFocus';
import { formatSince } from './formatTime';
import { GearThumb } from './GearThumb';
import { dayMonth, plural } from './team/teamFormat';
import { invitationsPreview, longestLoans, teamCounts } from './teamSummary';
import { useNow } from './useNow';
import './shared.css';
import './WarehouseOverview.css';

export const TEAM_OVERVIEW_TITLE = 'Przegląd zespołu';

/**
 * „Przegląd zespołu”: the side panel in ZESPÓŁ with nothing selected, the sibling of „Stan magazynu” (same counters
 * and rows). Counters: people, people holding gear, and for an admin the invitations waiting; a member sees the
 * items out instead (invitations are admin-only data). Then the three loans out the longest (a row opens the item's
 * card), an admin's pending invitations, and a hint.
 */
export function TeamOverview() {
  const data = useGearStore((s) => s.data);
  const invitations = useGearStore((s) => s.team.invitations);
  // Until the first load of the admin data succeeds the count is unknown (a background reload keeps `ready`).
  const invitesKnown = useGearStore((s) => s.team.status === 'ready');
  const currentUserId = useGearStore((s) => s.currentUserId);
  const org = useAuthStore((s) => s.membership?.workspaceName ?? '');
  const now = useNow();
  const isAdmin = data.users.find((u) => u.id === currentUserId)?.role === 'admin';

  const counts = teamCounts(data);
  const longest = longestLoans(data, 3);
  const invites = invitationsPreview(isAdmin ? invitations : [], 3);
  const third = isAdmin
    ? invitesKnown
      ? { n: String(invitations.length), label: plural(invitations.length, 'zaproszenie czeka', 'zaproszenia czekają', 'zaproszeń czeka') }
      : { n: '—', label: 'zaproszenia czekają' }
    : { n: String(counts.itemsOut), label: plural(counts.itemsOut, 'sztuka poza magazynem', 'sztuki poza magazynem', 'sztuk poza magazynem') };

  // The row goes away with the overview: the opened card takes focus (its heading), not <body>.
  const openAsset = (assetId: string) => {
    requestCardFocus(`asset:${assetId}`);
    useGearStore.getState().focusAsset(assetId);
  };

  return (
    <div className="overview">
      <header className="overview__head">
        <h2 className="overview__title">{TEAM_OVERVIEW_TITLE}</h2>
        {org && <span className="overview__where">{org}</span>}
      </header>

      <dl className="overview__stats">
        <div className="overview__stat"><dt>{plural(counts.people, 'osoba', 'osoby', 'osób')}</dt><dd>{counts.people}</dd></div>
        <div className="overview__stat"><dt>{plural(counts.holding, 'ma sprzęt', 'mają sprzęt', 'ma sprzęt')}</dt><dd>{counts.holding}</dd></div>
        <div className="overview__stat"><dt>{third.label}</dt><dd>{third.n}</dd></div>
      </dl>

      <section className="overview__block">
        <h3 className="overview__label">Najdłużej poza magazynem</h3>
        {longest.length === 0 ? (
          <p className="overview__calm">Cały sprzęt jest na miejscu.</p>
        ) : (
          <ul className="overview__who">
            {longest.map((l) => {
              const since = formatSince(l.since, now);
              return (
                <li key={l.assetId}>
                  <button type="button" className="overview__row" aria-label={`${l.name}, ${l.person}, ${since}`} onClick={() => openAsset(l.assetId)}>
                    <GearThumb category={l.category} size={30} />
                    <span className="overview__name"><b>{l.name}</b>{` · ${l.person}`}</span>
                    <em className="overview__since">{since}</em>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Not loaded yet (or the first load failed): no section rather than a false „nobody is waiting”. */}
      {isAdmin && invitesKnown && (
        <section className="overview__block">
          <h3 className="overview__label">Zaproszenia</h3>
          {invites.shown.length === 0 ? (
            <p className="overview__calm">Nikt nie czeka na dołączenie.</p>
          ) : (
            <ul className="overview__invites">
              {invites.shown.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    className="overview__ev"
                    onClick={() => useGearStore.getState().select({ kind: 'invitation', id: i.id })}
                  >
                    <span className="overview__line">{i.email}</span>
                    <span className="overview__muted">ważne do {dayMonth(i.expiresAt)}</span>
                  </button>
                </li>
              ))}
              {invites.more > 0 && <li className="overview__more-line">+{invites.more}</li>}
            </ul>
          )}
        </section>
      )}

      <p className="overview__hint">Kliknij osobę na liście, żeby zobaczyć jej sprzęt i historię.</p>
    </div>
  );
}
