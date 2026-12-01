import type { ReactNode } from 'react';
import { useGearStore } from '../store/useGearStore';
import { ActivityLog } from './ActivityLog';
import { BottomSheet } from './BottomSheet';
import { ListView } from './ListView';
import { selectionTitle } from './selectionTitle';
import { SidePanelContent } from './SidePanel';
import { TopBar } from './TopBar';
import { MOBILE_QUERY } from '../styles/breakpoints';
import { useMediaQuery } from './useMediaQuery';
import './AppShell.css';

/** `scene={null}` means the 3D view is unavailable: the EXPLORE tab is hidden and `notice` explains why. */
export function AppShell({ scene, notice }: { scene: ReactNode; notice?: string }) {
  const storedView = useGearStore((s) => s.view);
  // Without a scene, show the list right away instead of an empty main until App syncs the store.
  const view = scene == null && storedView === 'explore' ? 'list' : storedView;
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const data = useGearStore((s) => s.data);
  const selection = useGearStore((s) => s.selection);
  const select = useGearStore((s) => s.select);

  return (
    <div className="app-shell" data-view={view} data-sheet-open={isMobile && selection != null}>
      <TopBar showExplore={scene != null} view={view} />
      {notice && <p className="app-shell__notice" role="status">{notice}</p>}
      <div className="app-shell__body">
        <main className="app-shell__main">
          {/* The scene stays mounted outside EXPLORE: unmounting the Canvas tears down drei <Html>
              roots mid-render (React error + removeChild crash) and would also lose the camera. */}
          {scene != null && (
            <div
              className="app-shell__scene"
              style={view === 'explore' ? undefined : { visibility: 'hidden' }}
              inert={view !== 'explore'}
            >
              {scene}
            </div>
          )}
          {view === 'list' && <ListView />}
          {view === 'activity' && <ActivityLog />}
        </main>
        {/* One element tree for both layouts: crossing 760 px must not remount the card or its open dialog. */}
        <BottomSheet
          docked={!isMobile}
          open={selection != null}
          onClose={() => select(null)}
          title={selectionTitle(data, selection)}
        >
          <SidePanelContent />
        </BottomSheet>
      </div>
    </div>
  );
}
