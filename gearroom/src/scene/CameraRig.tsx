import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useEffectEvent, useImperativeHandle, useRef, type ComponentRef, type Ref } from 'react';
import { TOUCH, Vector3, type OrthographicCamera } from 'three';
import { useGearStore, type View } from '../store/useGearStore';
import { MOBILE_QUERY } from '../styles/breakpoints';
import { wasKeyboardAction } from '../ui/motion/inputModality';
import { play } from '../ui/motion/play';
import { DURATION } from '../ui/motion/tokens';
import { prefersReducedMotion } from '../ui/motion/useReducedMotion';
import { DEFAULT_CAMERA, ROOM, slotPosition } from './layout';
import type { Quarter } from '../domain/viewQuarter';
import { quarterAzimuth, quarterTurnAngle } from './viewQuarter';
import { nearestQuarter, startTurn, turnAngle, turnDone, type Turn } from './viewTurn';

/** Azimuth of the default camera position, seen from above (π/4 for [10, 10, 10]). */
const DEFAULT_AZIMUTH = Math.atan2(DEFAULT_CAMERA.offset[0], DEFAULT_CAMERA.offset[2]);
const TILT = Math.PI / 3.3;
const MIN_ZOOM = 40;
const MAX_ZOOM = 200;
const FOCUS_ZOOM = 160;
/** Expanded bottom-sheet height in EXPLORE on mobile, as a share of the viewport (AppShell.css). */
const MOBILE_SHEET_SHARE = 0.5;
const TWEEN_SECONDS = 0.6;
/** Free orbit around the chosen quarter's centre view, either way. */
const WOBBLE = Math.PI / 4;
const Y_AXIS = new Vector3(0, 1, 0);

export interface CameraRigHandle {
  resetView(): void;
  zoomBy(factor: number): void;
}

type Controls = ComponentRef<typeof OrbitControls>;

interface Tween {
  fromTarget: Vector3;
  toTarget: Vector3;
  fromZoom: number;
  toZoom: number;
  /** performance.now() at start: R3F's clock does not tick while a demand-rendered canvas is idle. */
  startedAt: number;
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const matches = (query: string) => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;

/**
 * Pixels the focused point should sit above the canvas centre. On mobile the bottom sheet covers the
 * lower MOBILE_SHEET_SHARE of the viewport; the centre of what stays visible is a quarter of the
 * viewport height above the canvas centre (independent of the top bar height).
 */
const focusLiftPx = () => (matches(MOBILE_QUERY) ? (window.innerHeight * MOBILE_SHEET_SHARE) / 2 : 0);

/** World position of an asset's home slot (for CHECKED_OUT assets this is where the marker sits). */
function homeSlotTarget(assetId: string): Vector3 | null {
  const { data } = useGearStore.getState();
  const asset = data.assets.find((a) => a.id === assetId);
  const slot = asset && data.slots.find((s) => s.id === asset.homeSlotId);
  const fixture = slot && data.fixtures.find((f) => f.id === slot.fixtureId);
  return slot && fixture ? new Vector3(...slotPosition(fixture, slot)) : null;
}

/** Move target and camera by the same offset so the viewing angle is kept. */
function moveTargetTo(c: Controls, camera: OrthographicCamera, next: Vector3) {
  const delta = next.clone().sub(c.target);
  c.target.add(delta);
  camera.position.add(delta);
}

/** Keep the orbit target (and therefore panning) inside the room's floor rectangle. */
function clampTargetToRoom(c: Controls, camera: OrthographicCamera) {
  const t = c.target;
  const x = clamp(t.x, -ROOM.width / 2, ROOM.width / 2);
  const z = clamp(t.z, -ROOM.depth / 2, ROOM.depth / 2);
  if (x !== t.x || z !== t.z) moveTargetTo(c, camera, new Vector3(x, t.y, z));
}

function applyZoom(camera: OrthographicCamera, zoom: number) {
  camera.zoom = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
  camera.updateProjectionMatrix();
}

const azimuthLimits = (q: Quarter) => {
  const base = quarterAzimuth(q, DEFAULT_AZIMUTH);
  return { min: base - WOBBLE, max: base + WOBBLE };
};
/** Quarter 0's limits: the controls start with them (the camera is created for the default view). */
const START_LIMITS = azimuthLimits(0);

function setLimits(c: Controls, q: Quarter | null) {
  const l = q === null ? { min: -Infinity, max: Infinity } : azimuthLimits(q);
  c.minAzimuthAngle = l.min;
  c.maxAzimuthAngle = l.max;
}

/** Turn the orbit target and the camera together about the room centre (vertical axis) by `angle`. */
function turnAboutRoom(c: Controls, camera: OrthographicCamera, angle: number) {
  const offset = camera.position.clone().sub(c.target).applyAxisAngle(Y_AXIS, angle);
  c.target.applyAxisAngle(Y_AXIS, angle);
  camera.position.copy(c.target).add(offset);
}

/**
 * Orbit controls with a fixed tilt, ±45° azimuth around the chosen view quarter (store `viewQuarter`, 90° steps),
 * clamped zoom and pan, plus the search focus move. The canvas renders on demand, so every camera change invalidates.
 * A new quarter turns the view smoothly (`--d-rotate`, `--ease-in-out`), interruptible; `onTurn` gets the view-turn
 * angle (rad about the room centre) on every step, so the key light can turn along.
 */
export function CameraRig({ ref, onTurn }: { ref?: Ref<CameraRigHandle>; onTurn?: (angle: number) => void }) {
  const get = useThree((s) => s.get);
  const controls = useRef<Controls>(null);
  const tween = useRef<Tween | null>(null);
  /** The quarter turn in progress (null at rest). */
  const turn = useRef<Turn | null>(null);
  /** View-turn angle (rad) applied to the camera so far, accumulated since mount: ≡ viewQuarter·90° at rest. */
  const applied = useRef(0);
  /** Reduced motion: the fade-out before an instant turn. */
  const fading = useRef<Animation | null>(null);

  const clampTarget = () => {
    // Not mid-turn: clamping every frame would bend the path; the turn clamps once when it lands.
    if (controls.current && !turn.current) clampTargetToRoom(controls.current, get().camera as OrthographicCamera);
  };

  /**
   * Turn the view to `angle` (camera, target, key light). Walls and labels follow the quarter nearest to the camera's
   * real azimuth (turn plus the user's free orbit within the quarter), so they switch when the camera actually passes
   * half way between two quarter views; a landed turn sets the target quarter (`shown`), never a ±45° tie.
   */
  const applyAngle = (c: Controls, angle: number, shown?: Quarter) => {
    const camera = get().camera as OrthographicCamera;
    turnAboutRoom(c, camera, angle - applied.current);
    applied.current = angle;
    onTurn?.(angle);
    const off = camera.position.clone().sub(c.target);
    useGearStore.getState().setShownQuarter(shown ?? nearestQuarter(Math.atan2(off.x, off.z) - DEFAULT_AZIMUTH));
  };

  /** Land the turn exactly on its goal, with the final quarter's limits and the target back on the floor. */
  const finishTurn = () => {
    const c = controls.current;
    const t = turn.current;
    if (!c || !t) return;
    applyAngle(c, t.goal, useGearStore.getState().viewQuarter);
    turn.current = null;
    setLimits(c, useGearStore.getState().viewQuarter);
    clampTargetToRoom(c, get().camera as OrthographicCamera);
    c.update();
    get().invalidate();
  };

  const stopFade = () => {
    fading.current?.cancel();
    fading.current = null;
  };

  useImperativeHandle(ref, () => ({
    resetView() {
      const c = controls.current;
      if (!c) return;
      const camera = get().camera as OrthographicCamera;
      tween.current = null;
      // SceneControls sets quarter 0 first, which starts a turn: the default view replaces it.
      turn.current = null;
      stopFade();
      applied.current = 0;
      onTurn?.(0);
      useGearStore.getState().setShownQuarter(0);
      setLimits(c, 0);
      c.target.set(...DEFAULT_CAMERA.target);
      camera.position.set(...DEFAULT_CAMERA.position);
      applyZoom(camera, DEFAULT_CAMERA.zoom);
      c.update();
      get().invalidate();
    },
    zoomBy(factor) {
      const camera = get().camera as OrthographicCamera;
      tween.current = null;
      applyZoom(camera, camera.zoom * factor);
      controls.current?.update();
      get().invalidate();
    },
  }), [get, onTurn]);

  // The camera is created for the default view, so a rig that mounts (sign-in, workspace switch) starts at quarter 0:
  // the walls follow the store and must agree with the camera.
  useEffect(() => {
    const s = useGearStore.getState();
    s.setViewQuarter(0);
    s.setShownQuarter(0);
    return () => {
      fading.current?.cancel();
      fading.current = null;
    };
  }, []);

  // A new quarter turns the room about its centre by the same number of 90° steps: target and camera turn together,
  // so zoom, the framing on screen and the wobble within the quarter are kept. The turn eases over `--d-rotate`; a click
  // during it extends it from the current angle (viewTurn). The azimuth limits are lifted while turning, or update()
  // would clamp the camera mid-way, and set to the new quarter's when it lands. The room is not square, so the turned
  // target is then clamped to the floor again. Reduced motion: a quick fade with an instant turn; a hidden scene
  // (another tab) or a keyboard press (Enter/Space on ⟲/⟳) turns at once.
  const quarterChanged = useEffectEvent((from: Quarter, to: Quarter, view: View) => {
    const c = controls.current;
    if (!c) return;
    const delta = quarterTurnAngle(from, to);
    const now = performance.now();
    tween.current = null;
    if (view !== 'explore' || wasKeyboardAction()) {
      stopFade();
      turn.current = startTurn(turn.current, applied.current, delta, now, 0);
      finishTurn();
    } else if (prefersReducedMotion()) {
      turn.current = startTurn(turn.current, applied.current, delta, now, 0);
      if (fading.current) return; // the pending swap lands on the latest goal
      const el = get().gl.domElement;
      const out = play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: DURATION['fade-exit'], fill: 'forwards' });
      if (!out) return finishTurn();
      fading.current = out;
      out.finished.then(
        () => {
          if (fading.current !== out) return;
          fading.current = null;
          finishTurn();
          out.cancel();
          play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: DURATION.fade });
        },
        () => {},
      );
    } else {
      stopFade();
      turn.current = startTurn(turn.current, applied.current, delta, now);
      setLimits(c, null);
      get().invalidate();
    }
  });
  useEffect(
    () =>
      useGearStore.subscribe((state, prev) => {
        if (state.viewQuarter !== prev.viewQuarter) quarterChanged(prev.viewQuarter, state.viewQuarter, state.view);
      }),
    [],
  );

  // React to focus requests made while the scene is mounted; an older one leaves the default view.
  useEffect(
    () =>
      useGearStore.subscribe((state, prev) => {
        const c = controls.current;
        if (!state.focus || state.focus === prev.focus || !c) return;
        const target = homeSlotTarget(state.focus.assetId);
        if (!target) return;
        const camera = get().camera as OrthographicCamera;
        const toZoom = clamp(Math.max(camera.zoom, FOCUS_ZOOM), MIN_ZOOM, MAX_ZOOM);
        const lift = focusLiftPx();
        // Moving the target down the screen by `lift` px shows the asset that far above the centre.
        if (lift) target.add(new Vector3(0, -1, 0).applyQuaternion(camera.quaternion).multiplyScalar(lift / toZoom));
        // Jump while the scene is hidden (another tab is open): no frames are spent on an unseen tween.
        if (prefersReducedMotion() || state.view !== 'explore') {
          tween.current = null;
          moveTargetTo(c, camera, target);
          applyZoom(camera, toZoom);
          c.update();
        } else {
          tween.current = { fromTarget: c.target.clone(), toTarget: target, fromZoom: camera.zoom, toZoom, startedAt: performance.now() };
        }
        get().invalidate();
      }),
    [get],
  );

  useFrame((state) => {
    const c = controls.current;
    const spin = turn.current;
    if (c && spin && !fading.current) {
      const now = performance.now();
      applyAngle(c, turnAngle(spin, now));
      if (turnDone(spin, now)) finishTurn();
      else {
        c.update();
        state.invalidate();
      }
    }
    const tw = tween.current;
    if (!c || !tw) return;
    const camera = state.camera as OrthographicCamera;
    const t = Math.min(1, (performance.now() - tw.startedAt) / 1000 / TWEEN_SECONDS);
    const k = easeOutCubic(t);
    moveTargetTo(c, camera, tw.fromTarget.clone().lerp(tw.toTarget, k));
    applyZoom(camera, tw.fromZoom + (tw.toZoom - tw.fromZoom) * k);
    c.update();
    if (t >= 1) tween.current = null;
    else state.invalidate();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={DEFAULT_CAMERA.target}
      enableRotate
      enablePan
      enableZoom
      screenSpacePanning={false}
      minPolarAngle={TILT}
      maxPolarAngle={TILT}
      // Constant on purpose: the limits are set imperatively per quarter (setLimits), never re-applied by a render.
      minAzimuthAngle={START_LIMITS.min}
      maxAzimuthAngle={START_LIMITS.max}
      minZoom={MIN_ZOOM}
      maxZoom={MAX_ZOOM}
      // Touch: one finger pans (no rotation), two fingers pinch-zoom and pan.
      touches={{ ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_PAN }}
      onChange={clampTarget}
      onStart={() => {
        tween.current = null;
        // Grabbing the view mid-turn lands the turn at once, so limits, walls and labels stay consistent.
        finishTurn();
      }}
    />
  );
}
