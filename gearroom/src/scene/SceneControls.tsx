import { useContext, useEffect, useRef, type MouseEvent, type RefObject } from 'react';
import { draftChangeCount } from '../domain/draftChanges';
import type { Fixture } from '../domain/types';
import { uuid } from '../lib/uuid';
import { useGearStore } from '../store/useGearStore';
import { MOBILE_QUERY } from '../styles/breakpoints';
import { ConfirmDiscardContext } from '../ui/discardConfirm';
import { useDraftIssues } from '../ui/useDraftIssues';
import { noteKeyboardAction } from '../ui/motion/inputModality';
import { useMediaQuery } from '../ui/useMediaQuery';
import { LAYOUT_TOAST } from '../ui/toast/actionToasts';
import { toastScope } from '../ui/toast/toastStore';
import type { CameraRigHandle } from './CameraRig';
import { nextQuarter } from './viewQuarter';

const ZOOM_STEP = 1.25;

/** Camera bar icons (24-unit grid, stroke only; styled by .scene-controls__icon). Decorative: each button has a name. */
const ICON_PATHS = {
  turnLeft: ['M4 12a8 8 0 1 0 3-6.2', 'M4 3v5h5'],
  turnRight: ['M20 12a8 8 0 1 1-3-6.2', 'M20 3v5h-5'],
  zoomIn: ['M12 5v14M5 12h14'],
  zoomOut: ['M5 12h14'],
} as const;

function Icon({ name }: { name: keyof typeof ICON_PATHS }) {
  return (
    <svg className="scene-controls__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {ICON_PATHS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

/**
 * DOM overlay in the scene corner: default view, 90° view turns and zoom (for everyone, in EXPLORE and build mode), plus the way into build mode („Tryb budowy”) and,
 * while building, „Zapisz układ (n)” and „Anuluj”.
 */
export function SceneControls({ rig }: { rig: RefObject<CameraRigHandle | null> }) {
  const build = useGearStore((s) => s.build);
  const fixtures = useGearStore((s) => s.data.fixtures);
  const view = useGearStore((s) => s.view);
  const isAdmin = useGearStore((s) => s.data.users.find((u) => u.id === s.currentUserId)?.role === 'admin');
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const issues = useDraftIssues();
  const store = useGearStore.getState;
  const confirmDiscard = useContext(ConfirmDiscardContext);
  // One operationId per draft state: a retry of the same draft (e.g. after NETWORK) is idempotent on the server,
  // a changed draft is a new operation.
  const opRef = useRef<{ draft: Fixture[]; id: string } | null>(null);

  const save = async () => {
    if (!build) return;
    if (opRef.current?.draft !== build.draft) opRef.current = { draft: build.draft, id: uuid() };
    const say = toastScope();
    if (await store().saveBuild(opRef.current.id)) {
      opRef.current = null;
      say(LAYOUT_TOAST);
    }
  };

  // Entering or leaving build mode unmounts the button that had focus: move it to the way back
  // („Anuluj” on entry, as „Zapisz układ (0)” is disabled; „Tryb budowy” on exit). Focus elsewhere stays put.
  const building = build != null;
  const wasBuilding = useRef(building);
  const groupRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (wasBuilding.current === building) return;
    wasBuilding.current = building;
    const active = document.activeElement;
    const lost = !active || active === document.body || groupRef.current?.contains(active);
    if (lost) (building ? cancelRef : editRef).current?.focus();
  }, [building]);

  const changes = build ? draftChangeCount(build.draft, fixtures) : 0;
  // A dirty draft is discarded only after the same confirm as leaving EXPLORE.
  // The rig follows the store's quarter (CameraRig); a rig that mounts later starts over at quarter 0.
  // Enter/Space on the turn buttons (click detail 0) is a keyboard action: the rig turns at once.
  const turn = (dir: 1 | -1, e: MouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0) noteKeyboardAction();
    store().setViewQuarter(nextQuarter(store().viewQuarter, dir));
  };
  const resetView = () => {
    store().setViewQuarter(0);
    rig.current?.resetView();
  };
  const cancel = () => (build?.dirty ? confirmDiscard(() => store().exitBuild()) : store().exitBuild());

  return (
    <div ref={groupRef} className="scene-controls" role="group" aria-label="Kamera">
      <button type="button" className="scene-controls__btn" onClick={resetView}>
        Widok domyślny
      </button>
      <button type="button" className="scene-controls__btn scene-controls__btn--icon" aria-label="Obróć widok w lewo" title="Obróć widok w lewo" onClick={(e) => turn(-1, e)}>
        <Icon name="turnLeft" />
      </button>
      <button type="button" className="scene-controls__btn scene-controls__btn--icon" aria-label="Obróć widok w prawo" title="Obróć widok w prawo" onClick={(e) => turn(1, e)}>
        <Icon name="turnRight" />
      </button>
      <button type="button" className="scene-controls__btn scene-controls__btn--icon" aria-label="Przybliż" title="Przybliż" onClick={() => rig.current?.zoomBy(ZOOM_STEP)}>
        <Icon name="zoomIn" />
      </button>
      <button type="button" className="scene-controls__btn scene-controls__btn--icon" aria-label="Oddal" title="Oddal" onClick={() => rig.current?.zoomBy(1 / ZOOM_STEP)}>
        <Icon name="zoomOut" />
      </button>
      {!build && isAdmin && !isMobile && view === 'explore' && (
        <button ref={editRef} type="button" data-tour="build" className="scene-controls__btn scene-controls__btn--edit" onClick={() => store().enterBuild()}>
          Tryb budowy
        </button>
      )}
      {build && !isMobile && (
        <button
          type="button"
          className="scene-controls__btn scene-controls__btn--save"
          // `dirty` stays set after an edit is undone by hand, so no changes left also disables saving.
          disabled={build.saving || !build.dirty || changes === 0 || issues.length > 0}
          onClick={() => void save()}
        >
          Zapisz układ ({changes})
        </button>
      )}
      {build && (
        // On a phone (resized mid-build) only leaving is offered: editing needs the desktop scene.
        // Disabled while saving: leaving mid-save would let the save's result land on a later build.
        <button ref={cancelRef} type="button" className="scene-controls__btn" disabled={build.saving} onClick={cancel}>
          Anuluj
        </button>
      )}
    </div>
  );
}
