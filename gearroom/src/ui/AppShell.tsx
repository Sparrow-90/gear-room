import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useRefreshOnFocus } from '../data/useRefreshOnFocus';
import { HelpPanel } from '../onboarding/HelpPanel';
import { Spotlight } from '../onboarding/Spotlight';
import { WelcomeDialog } from '../onboarding/WelcomeDialog';
import { useGearStore } from '../store/useGearStore';
import { ActivityLog } from './ActivityLog';
import { BottomSheet } from './BottomSheet';
import { BuildPanel } from './BuildPanel';
import { BuildToolbar } from './BuildToolbar';
import { ConfirmDialog } from './ConfirmDialog';
import { ConfirmDiscardContext } from './discardConfirm';
import { ListView } from './ListView';
import { play } from './motion/play';
import { DURATION } from './motion/tokens';
import { clearViewMotion, isViewMotion } from './motion/viewMotion';
import { selectionSubtitle, selectionTitle } from './selectionTitle';
import { SidePanelContent } from './SidePanel';
import { StockPeek } from './StockPeek';
import { TeamView } from './TeamView';
import { Toaster } from './toast/Toaster';
import './toast/toastSession';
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
  // Phone, nothing selected, outside ZESPÓŁ and build mode: the „Stan magazynu” peek bar, which expands into the sheet.
  const peekable = isMobile && selection == null && !building && !showTeam;
  const [overviewOpen, setOverviewOpen] = useState(false);
  // A selection replaces the expanded overview; deselecting comes back to the bar, not to the expanded sheet.
  const [seenSelection, setSeenSelection] = useState(selection);
  if (seenSelection !== selection) {
    setSeenSelection(selection);
    if (selection != null && overviewOpen) setOverviewOpen(false);
  }
  const showOverview = peekable && overviewOpen;
  // Hiding the bar while the sheet is open blurs it, so the sheet has nothing to return focus to: on collapse the bar
  // takes focus back unless something else already holds it.
  const peekRef = useRef<HTMLButtonElement>(null);
  const wasOverviewOpen = useRef(false);
  useEffect(() => {
    if (wasOverviewOpen.current && !overviewOpen) {
      const active = document.activeElement;
      if (!active || active === document.body) peekRef.current?.focus({ preventScroll: true });
    }
    wasOverviewOpen.current = overviewOpen;
  }, [overviewOpen]);
  // An action waiting for „Odrzuć zmiany” (it discards the unsaved build draft).
  const [pending, setPending] = useState<(() => void) | null>(null);
  const confirmDiscard = useCallback((proceed: () => void) => setPending(() => proceed), []);
  const discardAndProceed = () => {
    const proceed = pending;
    setPending(null);
    proceed?.();
  };

  // Tab click (mockup §5): the new view fades in from a 2 px blur, 40 ms late; the scene, the only view that stays
  // mounted, fades out first (--d-fade-exit) and is inert at once. Keyboard and programmatic switches are instant.
  // List, activity and team unmount at once (a copy of the old DOM would put its text on screen twice).
  const mainRef = useRef<HTMLElement>(null);
  const shownView = useRef(view);
  const [sceneLeaving, setSceneLeaving] = useState(false);
  useLayoutEffect(() => {
    const prev = shownView.current;
    if (prev === view) return;
    shownView.current = view;
    const animated = isViewMotion(view);
    clearViewMotion();
    const main = mainRef.current;
    const sceneEl = main?.querySelector<HTMLElement>(':scope > .app-shell__scene');
    sceneEl?.getAnimations?.().forEach((a) => a.cancel());
    setSceneLeaving(false);
    if (!animated || !main) return;
    const next = view === 'explore' ? sceneEl : [...main.children].find((c) => !c.classList.contains('app-shell__scene'));
    const fade = next && play(next, [{ opacity: 0, filter: 'blur(2px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: DURATION.fade, delay: 40 });
    if (prev === 'explore' && sceneEl) {
      const out = play(sceneEl, [{ opacity: 1 }, { opacity: 0 }], { duration: DURATION['fade-exit'], fill: 'forwards' });
      if (out) {
        setSceneLeaving(true);
        // Not cancelled here: a cancel drops the forwards fill (opacity back to 1) before React hides the scene, and
        // the browser painted the room for one frame. Faded and then hidden, it stays so; the next view switch
        // cancels the scene's animations at its start (above).
        out.finished.then(() => setSceneLeaving(false), () => {});
      }
    }
    return () => fade?.cancel();
  }, [view]);

  return (
    <ConfirmDiscardContext.Provider value={confirmDiscard}>
      <div className="app-shell" data-view={view} data-sheet-open={isMobile && (selection != null || peekable)}>
        <TopBar showExplore={scene != null} view={view} confirmDiscard={confirmDiscard} />
        {notice && <p className="app-shell__notice" role="status">{notice}</p>}
        {/* Always rendered (empty when connected), so screen readers announce the text when it appears. */}
        {online && <p className="app-shell__offline" role="status">{offline ? 'Brak połączenia — dane mogą być nieaktualne.' : ''}</p>}
        {/* Phone (building is desktop-only, only „Anuluj” is offered): the bar sits above the body as before. */}
        {building && view === 'explore' && isMobile && <BuildToolbar />}
        <div className="app-shell__body">
          <main className="app-shell__main" ref={mainRef}>
            {/* Desktop: the bar floats over the top of the scene instead of pushing it down, so entering and leaving
                build mode keeps the canvas size and the room does not jump. */}
            {building && view === 'explore' && !isMobile && (
              <div className="app-shell__build-bar"><BuildToolbar /></div>
            )}
            {/* The scene stays mounted outside EXPLORE so the camera and the WebGL context survive view switches.
                (The former removeChild crash came from drei <Html> mounting before canvas init: see LabelsReady.) */}
            {scene != null && (
              <div
                className="app-shell__scene"
                style={view === 'explore' ? undefined : sceneLeaving ? { pointerEvents: 'none' } : { visibility: 'hidden' }}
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
            open={selection != null || buildPanel || showOverview}
            onClose={() => (showOverview ? setOverviewOpen(false) : buildPanel ? useGearStore.getState().selectDraftFixture(null) : select(null))}
            onCollapse={showOverview ? () => setOverviewOpen(false) : undefined}
            title={buildPanel ? 'TRYB BUDOWY' : showOverview ? 'Stan magazynu' : selectionTitle(data, selection)}
            subtitle={buildPanel || showOverview ? undefined : selectionSubtitle(data, selection)}
          >
            {buildPanel ? <BuildPanel /> : <SidePanelContent />}
          </BottomSheet>
          {peekable && <StockPeek buttonRef={peekRef} hidden={overviewOpen} onOpen={() => setOverviewOpen(true)} />}
          <Toaster />
          <HelpPanel hasExplore={scene != null} />
        </div>
        <WelcomeDialog hasExplore={scene != null} />
        <Spotlight />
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
