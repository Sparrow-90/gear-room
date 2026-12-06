import { useGearStore } from '../store/useGearStore';
import { COLORS, ROOM } from './layout';
import { visibleWalls, type Wall } from './viewQuarter';

const WALL = 0.12;
const FLOOR = 0.1;
const CUT = 0.012;

/** Direction (±1) of each wall from the room centre along its axis. */
const SIDE: Record<Wall, number> = { back: -1, left: -1, front: 1, right: 1 };

/**
 * Centre (x, z) and size (x, z) of `wall` outside the floor. It runs one WALL past the room towards `other` (the other
 * drawn wall, always adjacent), so the two meet in a closed outer corner; the end at the cut-away side stays flush.
 */
function wallBox(wall: Wall, other: Wall): { x: number; z: number; sx: number; sz: number } {
  const { width, depth } = ROOM;
  const along = (SIDE[other] * WALL) / 2;
  const across = (SIDE[wall] * WALL) / 2;
  return wall === 'back' || wall === 'front'
    ? { x: along, z: (SIDE[wall] * depth) / 2 + across, sx: width + WALL, sz: WALL }
    : { x: (SIDE[wall] * width) / 2 + across, z: along, sx: WALL, sz: depth + WALL };
}

/**
 * Cutaway "dollhouse" room: floor plus the two walls farthest from the camera (back (-z) and left (-x) in the default
 * view; they follow the view quarter) with a dark section line on top.
 */
export function Room() {
  const { width, depth, wallHeight } = ROOM;
  const walls = visibleWalls(useGearStore((s) => s.shownQuarter));

  return (
    <group>
      <mesh position={[0, -FLOOR / 2, 0]} receiveShadow>
        <boxGeometry args={[width, FLOOR, depth]} />
        <meshStandardMaterial color={COLORS.floor} roughness={0.95} />
      </mesh>

      {walls.map((wall, i) => {
        const { x, z, sx, sz } = wallBox(wall, walls[1 - i]);
        return (
          <group key={wall}>
            <mesh position={[x, wallHeight / 2 - FLOOR / 2, z]} receiveShadow>
              <boxGeometry args={[sx, wallHeight + FLOOR, sz]} />
              <meshStandardMaterial color={COLORS.wall} roughness={0.95} />
            </mesh>
            {/* section cut on top of the wall */}
            <mesh position={[x, wallHeight + CUT / 2, z]}>
              <boxGeometry args={[sx, CUT, sz]} />
              <meshBasicMaterial color={COLORS.cut} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
