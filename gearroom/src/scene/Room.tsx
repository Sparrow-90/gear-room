import { COLORS, ROOM } from './layout';

const WALL = 0.12;
const FLOOR = 0.1;
const CUT = 0.012;

/** Cutaway "dollhouse" room: floor plus back (-z) and left (-x) walls with a dark section line on top. */
export function Room() {
  const { width, depth, wallHeight } = ROOM;
  const backZ = -depth / 2 - WALL / 2;
  const leftX = -width / 2 - WALL / 2;
  const fullW = width + WALL;
  const fullD = depth + WALL;

  return (
    <group>
      <mesh position={[0, -FLOOR / 2, 0]} receiveShadow>
        <boxGeometry args={[width, FLOOR, depth]} />
        <meshStandardMaterial color={COLORS.floor} roughness={0.95} />
      </mesh>

      <mesh position={[-WALL / 2, wallHeight / 2 - FLOOR / 2, backZ]} receiveShadow>
        <boxGeometry args={[fullW, wallHeight + FLOOR, WALL]} />
        <meshStandardMaterial color={COLORS.wall} roughness={0.95} />
      </mesh>
      <mesh position={[leftX, wallHeight / 2 - FLOOR / 2, -WALL / 2]} receiveShadow>
        <boxGeometry args={[WALL, wallHeight + FLOOR, fullD]} />
        <meshStandardMaterial color={COLORS.wall} roughness={0.95} />
      </mesh>

      {/* section cut on top of the walls */}
      <mesh position={[-WALL / 2, wallHeight + CUT / 2, backZ]}>
        <boxGeometry args={[fullW, CUT, WALL]} />
        <meshBasicMaterial color={COLORS.cut} />
      </mesh>
      <mesh position={[leftX, wallHeight + CUT / 2, -WALL / 2]}>
        <boxGeometry args={[WALL, CUT, fullD]} />
        <meshBasicMaterial color={COLORS.cut} />
      </mesh>
    </group>
  );
}
