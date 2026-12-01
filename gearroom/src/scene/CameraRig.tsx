import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useImperativeHandle, useRef, type ComponentRef, type Ref } from 'react';
import { TOUCH, Vector3, type OrthographicCamera } from 'three';
import { useGearStore } from '../store/useGearStore';
import { MOBILE_QUERY } from '../styles/breakpoints';
import { DEFAULT_CAMERA, ROOM, slotPosition } from './layout';

/** Azimuth of the default camera position, seen from above (π/4 for [10, 10, 10]). */
const DEFAULT_AZIMUTH = Math.atan2(DEFAULT_CAMERA.offset[0], DEFAULT_CAMERA.offset[2]);
const TILT = Math.PI / 3.3;
const MIN_ZOOM = 40;
const MAX_ZOOM = 200;
const FOCUS_ZOOM = 160;
/** Expanded bottom-sheet height in EXPLORE on mobile, as a share of the viewport (AppShell.css). */
const MOBILE_SHEET_SHARE = 0.5;
const TWEEN_SECONDS = 0.6;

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
const prefersReducedMotion = () => matches('(prefers-reduced-motion: reduce)');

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

function applyZoom(camera: OrthographicCamera, zoom: number) {
  camera.zoom = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
  camera.updateProjectionMatrix();
}

/**
 * Orbit controls with a fixed tilt, ±45° azimuth around the default view, clamped zoom and pan,
 * plus the search focus move. The canvas renders on demand, so every camera change invalidates.
 */
export function CameraRig({ ref }: { ref?: Ref<CameraRigHandle> }) {
  const get = useThree((s) => s.get);
  const controls = useRef<Controls>(null);
  const tween = useRef<Tween | null>(null);

  useImperativeHandle(ref, () => ({
    resetView() {
      const c = controls.current;
      if (!c) return;
      const camera = get().camera as OrthographicCamera;
      tween.current = null;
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
  }), [get]);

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

  /** Keep the orbit target (and therefore panning) inside the room's floor rectangle. */
  const clampTarget = () => {
    const c = controls.current;
    if (!c) return;
    const t = c.target;
    const x = clamp(t.x, -ROOM.width / 2, ROOM.width / 2);
    const z = clamp(t.z, -ROOM.depth / 2, ROOM.depth / 2);
    if (x !== t.x || z !== t.z) moveTargetTo(c, get().camera as OrthographicCamera, new Vector3(x, t.y, z));
  };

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
      minAzimuthAngle={DEFAULT_AZIMUTH - Math.PI / 4}
      maxAzimuthAngle={DEFAULT_AZIMUTH + Math.PI / 4}
      minZoom={MIN_ZOOM}
      maxZoom={MAX_ZOOM}
      // Touch: one finger pans (no rotation), two fingers pinch-zoom and pan.
      touches={{ ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_PAN }}
      onChange={clampTarget}
      onStart={() => { tween.current = null; }}
    />
  );
}
