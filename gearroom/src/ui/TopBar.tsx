import { useGearStore, type View } from '../store/useGearStore';
import { SearchBox } from './SearchBox';

const TABS: { view: View; label: string }[] = [
  { view: 'explore', label: 'EXPLORE' },
  { view: 'list', label: 'LISTA' },
  { view: 'activity', label: 'AKTYWNOŚĆ' },
];

export function TopBar({ showExplore = true, view: shownView }: { showExplore?: boolean; view?: View }) {
  const storedView = useGearStore((s) => s.view);
  const view = shownView ?? storedView;
  const setView = useGearStore((s) => s.setView);
  const users = useGearStore((s) => s.data.users);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const setCurrentUser = useGearStore((s) => s.setCurrentUser);
  const resetDemo = useGearStore((s) => s.resetDemo);

  return (
    <header className="topbar">
      <div className="topbar__cell topbar__logo">gearroom.</div>
      <nav className="topbar__tabs" aria-label="Widoki">
        {TABS.filter((t) => showExplore || t.view !== 'explore').map((t) => (
          <button
            key={t.view}
            type="button"
            className="topbar__cell topbar__tab"
            aria-current={view === t.view ? 'page' : undefined}
            onClick={() => setView(t.view)}
          >
            {t.label}
          </button>
        ))}
      </nav>
      <div className="topbar__cell topbar__search"><SearchBox /></div>
      <label className="topbar__cell topbar__user">
        <span className="visually-hidden">Użytkownik</span>
        <select value={currentUserId} onChange={(e) => setCurrentUser(e.target.value)}>
          {users.map((u) => (
            <option key={u.id} value={u.id}>{u.name} · {u.role === 'admin' ? 'admin' : 'członek'}</option>
          ))}
        </select>
      </label>
      <button type="button" className="topbar__cell topbar__reset" onClick={resetDemo}>Reset demo</button>
    </header>
  );
}
