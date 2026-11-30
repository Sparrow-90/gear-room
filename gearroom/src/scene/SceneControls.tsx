import type { RefObject } from 'react';
import type { CameraRigHandle } from './CameraRig';

const ZOOM_STEP = 1.25;

/** DOM overlay in the scene corner: default view and zoom buttons. */
export function SceneControls({ rig }: { rig: RefObject<CameraRigHandle | null> }) {
  return (
    <div className="scene-controls" role="group" aria-label="Kamera">
      <button type="button" className="scene-controls__btn" onClick={() => rig.current?.resetView()}>
        Widok domyślny
      </button>
      <button type="button" className="scene-controls__btn" aria-label="Przybliż" onClick={() => rig.current?.zoomBy(ZOOM_STEP)}>
        +
      </button>
      <button type="button" className="scene-controls__btn" aria-label="Oddal" onClick={() => rig.current?.zoomBy(1 / ZOOM_STEP)}>
        −
      </button>
    </div>
  );
}
