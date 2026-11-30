import type { ReactNode } from 'react';
import { useGearStore } from '../store/useGearStore';
import { ActivityLog } from './ActivityLog';
import { ListView } from './ListView';
import { SidePanel } from './SidePanel';
import { TopBar } from './TopBar';
import './AppShell.css';

export function AppShell({ scene }: { scene: ReactNode }) {
  const view = useGearStore((s) => s.view);

  return (
    <div className="app-shell">
      <TopBar />
      <div className="app-shell__body">
        <main className="app-shell__main">
          {view === 'explore' &&
            (scene ?? (
              <div className="scene-placeholder">
                <h2>Widok 3D — wkrótce</h2>
                <p>Na razie użyj widoku LISTA.</p>
              </div>
            ))}
          {view === 'list' && <ListView />}
          {view === 'activity' && <ActivityLog />}
        </main>
        <SidePanel />
      </div>
    </div>
  );
}
