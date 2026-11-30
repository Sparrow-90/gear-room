import type { ReactNode } from 'react';
import { useGearStore } from '../store/useGearStore';
import { ActivityLog } from './ActivityLog';
import { ListView } from './ListView';
import { SidePanel } from './SidePanel';
import { TopBar } from './TopBar';
import './AppShell.css';

/** `scene={null}` means the 3D view is unavailable: the EXPLORE tab is hidden and `notice` explains why. */
export function AppShell({ scene, notice }: { scene: ReactNode; notice?: string }) {
  const view = useGearStore((s) => s.view);

  return (
    <div className="app-shell">
      <TopBar showExplore={scene != null} />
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
