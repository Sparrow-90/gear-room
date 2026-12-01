import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Plane, Vector3 } from 'three';
import { GRID } from '../domain/fixtureTypes';
import { issueFixtureIds, validateLayout } from '../domain/layout';
import { useGearStore } from '../store/useGearStore';
import { Fixture3D } from './Fixture3D';
import { COLORS, ROOM } from './layout';

/** Floor plane y = 0 and the hit point, allocated once (not per pointer move). */
const FLOOR = new Plane(new Vector3(0, 1, 0), 0);
const HIT = new Vector3();
/** A dragged fixture may leave the room (it turns red) but not by more than this, so it can't get lost. */
const MARGIN = 1;
const clamp = (v: number, max: number) => Math.min(max, Math.max(-max, v));

interface Drag { id: string; pointerId: number; dx: number; dz: number }
type Toggle = { enabled: boolean };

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
  const get = useThree((s) => s.get);
  const drag = useRef<Drag | null>(null);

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
    const end = () => {
      if (!drag.current) return;
      drag.current = null;
      const c = get().controls as unknown as Toggle | null;
      if (c) c.enabled = true;
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('blur', end);
    // The canvas holds the capture (R3F captures on the DOM target); losing it any other way also ends the drag.
    const lost = (e: PointerEvent) => {
      if (drag.current && e.pointerId === drag.current.pointerId) end();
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
    useGearStore.getState().moveDraftFixture(d.id, x, z);
    get().invalidate();
  };

  return (
    <>
      <FloorGrid />
      {draft.map((f) => (
        <Fixture3D
          key={f.id}
          fixture={f}
          tint={problems.has(f.id) ? COLORS.danger : undefined}
          selected={f.id === selectedId}
          onPointerDown={onDown(f.id, f.x, f.z)}
          onPointerMove={onMove}
        />
      ))}
    </>
  );
}
