import { useCallback, useState, type ReactNode } from 'react';
import { useAuthStore } from '../auth/useAuthStore';
import { useGearStore } from '../store/useGearStore';
import { ActivityLog } from './ActivityLog';
import { BottomSheet } from './BottomSheet';
import { BuildPanel } from './BuildPanel';
import { BuildToolbar } from './BuildToolbar';
import { ConfirmDialog } from './ConfirmDialog';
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
  const signedIn = useAuthStore((s) => s.phase === 'member');
  const data = useGearStore((s) => s.data);
  const selection = useGearStore((s) => s.selection);
  const select = useGearStore((s) => s.select);
  const building = useGearStore((s) => s.build != null);
  // Build mode needs the desktop scene; resized to a phone mid-build, the sheet falls back to the selection
  // (dismissable as usual) while the toolbar explains and keeps the draft.
  const buildPanel = building && !isMobile;
  // An action waiting for „Odrzuć zmiany” (it discards the unsaved build draft).
  const [pending, setPending] = useState<(() => void) | null>(null);
  const confirmDiscard = useCallback((proceed: () => void) => setPending(() => proceed), []);
  const discardAndProceed = () => {
    const proceed = pending;
    setPending(null);
    proceed?.();
  };

  return (
    <div className="app-shell" data-view={view} data-sheet-open={isMobile && selection != null}>
      <TopBar showExplore={scene != null} view={view} confirmDiscard={confirmDiscard} />
      {notice && <p className="app-shell__notice" role="status">{notice}</p>}
      {signedIn && (
        <p className="app-shell__notice" role="status">
          Tryb przejściowy: dane pokoju są jeszcze lokalne (demo). Podłączenie do bazy w kolejnym kroku.
        </p>
      )}
      {building && view === 'explore' && <BuildToolbar />}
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
        {/* In build mode the panel shows the selected draft fixture instead of asset / fixture details. */}
        <BottomSheet
          docked={!isMobile}
          open={selection != null || buildPanel}
          onClose={() => (buildPanel ? useGearStore.getState().selectDraftFixture(null) : select(null))}
          title={buildPanel ? 'TRYB BUDOWY' : selectionTitle(data, selection)}
        >
          {buildPanel ? <BuildPanel /> : <SidePanelContent />}
        </BottomSheet>
      </div>
      <ConfirmDialog
        open={pending != null}
        title="NIEZAPISANE ZMIANY"
        message="Masz niezapisane zmiany układu. Odrzucić je?"
        confirmLabel="Odrzuć zmiany"
        cancelLabel="Wróć do edycji"
        onConfirm={discardAndProceed}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
