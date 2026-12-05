import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useRefreshOnFocus } from '../data/useRefreshOnFocus';
import { useGearStore } from '../store/useGearStore';
import { ActivityLog } from './ActivityLog';
import { BottomSheet } from './BottomSheet';
import { BuildPanel } from './BuildPanel';
import { BuildToolbar } from './BuildToolbar';
import { ConfirmDialog } from './ConfirmDialog';
import { ConfirmDiscardContext } from './discardConfirm';
import { ListView } from './ListView';
import { selectionTitle } from './selectionTitle';
import { SidePanelContent } from './SidePanel';
import { TeamView } from './TeamView';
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
  const online = useGearStore((s) => s.mode === 'online');
  const offline = useGearStore((s) => s.mode === 'online' && s.live === 'offline');
  useRefreshOnFocus(online);
  const showTeam = view === 'team' && online;
  const isAdmin = useGearStore((s) => s.data.users.find((u) => u.id === s.currentUserId)?.role === 'admin');
  // Invitations and the link are loaded on entering the tab and when the role changes while it is open (a no-op for
  // members; for a demoted admin it clears what was loaded).
  useEffect(() => {
    if (showTeam) void useGearStore.getState().reloadTeam();
  }, [showTeam, isAdmin]);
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
    <ConfirmDiscardContext.Provider value={confirmDiscard}>
      <div className="app-shell" data-view={view} data-sheet-open={isMobile && selection != null}>
        <TopBar showExplore={scene != null} view={view} confirmDiscard={confirmDiscard} />
        {notice && <p className="app-shell__notice" role="status">{notice}</p>}
        {/* Always rendered (empty when connected), so screen readers announce the text when it appears. */}
        {online && <p className="app-shell__offline" role="status">{offline ? 'Brak połączenia — dane mogą być nieaktualne.' : ''}</p>}
        {building && view === 'explore' && <BuildToolbar />}
        <div className="app-shell__body">
          <main className="app-shell__main">
            {/* The scene stays mounted outside EXPLORE so the camera and the WebGL context survive view switches.
                (The former removeChild crash came from drei <Html> mounting before canvas init: see LabelsReady.) */}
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
            {showTeam && <TeamView />}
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
    </ConfirmDiscardContext.Provider>
  );
}
