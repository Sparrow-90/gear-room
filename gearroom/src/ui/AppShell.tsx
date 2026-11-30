import type { ReactNode } from 'react';
import { useGearStore } from '../store/useGearStore';
import { ActivityLog } from './ActivityLog';
import { ListView } from './ListView';
import { SidePanel } from './SidePanel';
import { TopBar } from './TopBar';
import './AppShell.css';

/** `scene={null}` means the 3D view is unavailable: the EXPLORE tab is hidden and `notice` explains why. */
export function AppShell({ scene, notice }: { scene: ReactNode; notice?: string }) {
  const storedView = useGearStore((s) => s.view);
  // Without a scene, show the list right away instead of an empty main until App syncs the store.
  const view = scene == null && storedView === 'explore' ? 'list' : storedView;

  return (
    <div className="app-shell">
      <TopBar showExplore={scene != null} view={view} />
      {notice && <p className="app-shell__notice" role="status">{notice}</p>}
      <div className="app-shell__body">
        <main className="app-shell__main">
          {view === 'explore' && scene}
          {view === 'list' && <ListView />}
          {view === 'activity' && <ActivityLog />}
        </main>
        <SidePanel />
      </div>
    </div>
  );
}
