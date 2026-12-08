import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { CanvasTexture, Plane, Vector3, type Group, type Mesh, type MeshBasicMaterial } from 'three';
import { GRID } from '../domain/fixtureTypes';
import { issueFixtureIds, validateLayout } from '../domain/layout';
import type { Fixture } from '../domain/types';
import { useGearStore } from '../store/useGearStore';
import { progress } from '../ui/motion/easing';
import { DURATION } from '../ui/motion/tokens';
import { wasKeyboardAction } from '../ui/motion/inputModality';
import { prefersReducedMotion } from '../ui/motion/useReducedMotion';
import { Fixture3D } from './Fixture3D';
import { NearWallFade } from './NearWallFade';
import { fadesOnNearWall } from './fadeMaterials';
import { dropPose, followOffset, motionActive, snapOffset, type FixtureMotion } from './fixtureMotion';
import { COLORS, degToRad, fixtureBounds, ROOM } from './layout';

/** Floor plane y = 0 and the hit point, allocated once (not per pointer move). */
const FLOOR = new Plane(new Vector3(0, 1, 0), 0);
const HIT = new Vector3();
/** A dragged fixture may leave the room (it turns red) but not by more than this, so it can't get lost. */
const MARGIN = 1;
const clamp = (v: number, max: number) => Math.min(max, Math.max(-max, v));

interface Drag { id: string; pointerId: number; dx: number; dz: number }
type Toggle = { enabled: boolean };
/** A release this close to the snapped spot needs no glide (e.g. a plain click to select). */
const SNAP_EPS = 1e-3;

/** Soft round shadow (black, alpha falls off to the edge; used as `map`, whose alpha three.js honours), drawn once on first use. */
let shadowTexture: CanvasTexture | null = null;
function softShadow(): CanvasTexture {
  if (shadowTexture) return shadowTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const grd = g.createRadialGradient(32, 32, 6, 32, 32, 32);
    grd.addColorStop(0, 'rgba(0,0,0,1)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
  }
  shadowTexture = new CanvasTexture(c);
  return shadowTexture;
}

/**
 * A draft fixture with its build-mode motion (`motion`, mutated outside React and read here every frame):
 * - drop-in (`dropIn`, a fixture just added): it lands from above on `--ease-spring` while a soft shadow grows under it;
 * - drag: it leans towards the pointer (`motion.follow`, at most half a cell from the snapped spot the store holds; a
 *   wall-mounted fixture only along its wall), so it moves smoothly but never off its wall or out of the room;
 * - release: it eases from where it was let go to the snapped spot (`motion.snap`, `--d-snap`, `--ease-spring`).
 * The pose is written to the groups directly (no React render per frame); frames are requested only while moving.
 */
function DraftFixture({ fixture, motionOf, dropIn, faded, ...props }: {
  fixture: Fixture;
  /** The fixture's motion state, owned by BuildLayer (its pointer handlers start and stop the motion). */
  motionOf: (id: string) => FixtureMotion;
  dropIn: boolean;
  /** A wall fixture on a cut-away wall: drawn translucent. */
  faded: boolean;
} & Omit<ComponentProps<typeof Fixture3D>, 'fixture'>) {
  const outer = useRef<Group>(null);
  const body = useRef<Group>(null);
  const shadow = useRef<Mesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  // Fixture3D draws at the origin of `outer`, which carries the position plus the motion offset.
  const local = useMemo(() => ({ ...fixture, x: 0, z: 0 }), [fixture]);
  const [w, , d] = fixtureBounds(fixture.type);

  /** Write the pose for `now` (against the committed `fixture`); true while more frames are needed. */
  const pose = (now: number): boolean => {
    const g = outer.current;
    const b = body.current;
    if (!g || !b) return false;
    const motion = motionOf(fixture.id);
    let off: [number, number] = [0, 0];
    // Moved elsewhere meanwhile (arrow key, R): the glide is dropped, the fixture stands at its new spot.
    if (motion.snap && (motion.snap.tx !== fixture.x || motion.snap.tz !== fixture.z)) motion.snap = undefined;
    if (motion.follow) off = followOffset(motion.follow, fixture);
    else if (motion.snap) {
      const p = progress(motion.snap.startedAt, now, DURATION.snap);
      off = snapOffset([motion.snap.x - fixture.x, motion.snap.z - fixture.z], p);
      if (p >= 1) motion.snap = undefined;
    }
    g.position.set(fixture.x + off[0], 0, fixture.z + off[1]);

    const p = motion.drop === undefined ? 1 : progress(motion.drop, now, DURATION.drop);
    const drop = dropPose(p);
    b.position.y = drop.lift;
    b.scale.setScalar(drop.scale);
    if (shadow.current) {
      shadow.current.visible = p < 1;
      shadow.current.scale.set(drop.shadowScale, drop.shadowScale, 1);
      (shadow.current.material as MeshBasicMaterial).opacity = drop.shadowOpacity;
    }
    if (p >= 1) motion.drop = undefined;
    return motionActive(motion, now);
  };

  // A fixture added while building drops in: not under reduced motion, not when added from the keyboard, not the ones
  // there when building started. Once, when the fixture appears.
  const appeared = useEffectEvent(() => {
    if (dropIn && !prefersReducedMotion() && !wasKeyboardAction()) {
      motionOf(fixture.id).drop = performance.now();
      invalidate();
    }
  });
  useLayoutEffect(() => appeared(), []);

  // Every commit (new snapped spot, rotation): place the groups at once, before the frame is drawn.
  useLayoutEffect(() => {
    pose(performance.now());
  });

  useFrame((state) => {
    if (pose(performance.now())) state.invalidate();
  });

  return (
    <group ref={outer}>
      {dropIn && (
        <mesh ref={shadow} position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, degToRad(fixture.rotation)]} visible={false} raycast={() => null}>
          <planeGeometry args={[w * 1.25, d * 1.25 + 0.2]} />
          <meshBasicMaterial color={COLORS.ink} map={softShadow()} transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
      <group ref={body}>
        <NearWallFade on={faded}>
          <Fixture3D fixture={local} {...props} />
        </NearWallFade>
      </group>
    </group>
  );
}

/** 0.5 m grid on the floor of the room (x −4…4, z −3…3). */
function FloorGrid() {
  const positions = useMemo(() => {
    const pts: number[] = [];
    const hw = ROOM.width / 2;
    const hd = ROOM.depth / 2;
    for (let x = -hw; x <= hw + 1e-6; x += GRID) pts.push(x, 0, -hd, x, 0, hd);
    for (let z = -hd; z <= hd + 1e-6; z += GRID) pts.push(-hw, 0, z, hw, 0, z);
    return new Float32Array(pts);
  }, []);
  return (
    <lineSegments position={[0, 0.003, 0]} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color={COLORS.grid} transparent opacity={0.6} />
    </lineSegments>
  );
}

/**
 * Build mode scene content: floor grid and the draft fixtures (no assets). Fixtures with a layout problem are
 * tinted red, the selected one is outlined. Pointer down on a fixture selects it and drags it on the floor plane;
 * OrbitControls are off for the drag, which ends on any pointer up / cancel, lost pointer capture or window blur.
 */
export function BuildLayer() {
  const draft = useGearStore((s) => s.build?.draft);
  const selectedId = useGearStore((s) => s.build?.selectedId ?? null);
  const data = useGearStore((s) => s.data);
  const shownQuarter = useGearStore((s) => s.shownQuarter);
  const get = useThree((s) => s.get);
  const drag = useRef<Drag | null>(null);
  /** Motion state per fixture id (see DraftFixture), outside React state: it changes every frame. */
  const motions = useRef(new Map<string, FixtureMotion>());
  const motionOf = useCallback((id: string) => {
    let m = motions.current.get(id);
    if (!m) motions.current.set(id, (m = {}));
    return m;
  }, []);
  /** Fixtures in the draft when building started: they are there already, only later ones drop in. */
  const [initialIds] = useState(() => new Set(useGearStore.getState().build?.draft.map((f) => f.id)));

  const problems = useMemo(
    () => new Set(draft ? validateLayout(draft, data).flatMap(issueFixtureIds) : []),
    [draft, data],
  );

  // OrbitControls (makeDefault) is toggled directly: it handles the same native pointerdown, so a re-render
  // would come too late to stop it from orbiting.
  const setControls = (enabled: boolean) => {
    const c = get().controls as unknown as Toggle | null;
    if (c) c.enabled = enabled;
  };

  useEffect(() => {
    const canvas = get().gl.domElement;
    // A release (pointer up / cancel / lost capture) glides from the pointer to the snapped spot; blur or unmount
    // just puts the fixture there.
    const end = (e?: Event) => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      const c = get().controls as unknown as Toggle | null;
      if (c) c.enabled = true;
      const m = motions.current.get(d.id);
      if (!m?.follow) return;
      const follow = m.follow;
      m.follow = undefined;
      const f = useGearStore.getState().build?.draft.find((g) => g.id === d.id);
      if (!f) return;
      // Glide from where the fixture is drawn (snapped spot + bounded lean) to the snapped spot.
      const [ox, oz] = followOffset(follow, f);
      const glide = e && e.type !== 'blur' && (Math.abs(ox) > SNAP_EPS || Math.abs(oz) > SNAP_EPS);
      if (glide && !prefersReducedMotion()) m.snap = { x: f.x + ox, z: f.z + oz, tx: f.x, tz: f.z, startedAt: performance.now() };
      get().invalidate();
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('blur', end);
    // The canvas holds the capture (R3F captures on the DOM target); losing it any other way also ends the drag.
    const lost = (e: PointerEvent) => {
      if (drag.current && e.pointerId === drag.current.pointerId) end(e);
    };
    canvas.addEventListener('lostpointercapture', lost);
    return () => {
      canvas.removeEventListener('lostpointercapture', lost);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('blur', end);
      end();
    };
  }, [get]);

  if (!draft) return null;

  const onDown = (id: string, x: number, z: number) => (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    useGearStore.getState().selectDraftFixture(id);
    // Grabbing a fixture that is still landing or gliding puts it in place first.
    const m = motionOf(id);
    m.drop = undefined;
    m.snap = undefined;
    // Grab offset from the floor point under the pointer (not e.point, which lies on the raised body).
    if (!e.ray.intersectPlane(FLOOR, HIT)) return;
    drag.current = { id, pointerId: e.pointerId, dx: x - HIT.x, dz: z - HIT.z };
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
    setControls(false);
  };

  // On every fixture, not a parent group: Fixture3D's hover handler stops propagation of each move. While the
  // pointer is captured, the move reaches whichever fixture is hit first, or the captured one; both move `d.id`.
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    e.stopPropagation();
    if (!e.ray.intersectPlane(FLOOR, HIT)) return;
    const x = clamp(HIT.x + d.dx, ROOM.width / 2 + MARGIN);
    const z = clamp(HIT.z + d.dz, ROOM.depth / 2 + MARGIN);
    // The store snaps; the fixture itself leans towards the pointer (reduced motion: it jumps from cell to cell).
    if (!prefersReducedMotion()) motionOf(d.id).follow = [x, z];
    useGearStore.getState().moveDraftFixture(d.id, x, z);
    get().invalidate();
  };

  return (
    <>
      <FloorGrid />
      {draft.map((f) => (
        <DraftFixture
          key={f.id}
          fixture={f}
          motionOf={motionOf}
          dropIn={!initialIds.has(f.id)}
          faded={fadesOnNearWall(f, shownQuarter)}
          tint={problems.has(f.id) ? COLORS.danger : undefined}
          selected={f.id === selectedId}
          onPointerDown={onDown(f.id, f.x, f.z)}
          onPointerMove={onMove}
        />
      ))}
    </>
  );
}
