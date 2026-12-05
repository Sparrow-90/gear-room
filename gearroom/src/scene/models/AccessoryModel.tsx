import { RoundedBox } from '@react-three/drei';
import { Ed } from './outline';
import { MAT } from './parts';

/** Organizer tray: outer size, wall and floor thickness, the divider's x (left: filter and handle, right: card case). */
const TRAY_W = 0.3;
const TRAY_D = 0.2;
const TRAY_H = 0.045;
const WALL = 0.006;
const FLOOR = 0.005;
const DIVIDER_X = 0.055;

/** Walls of the open tray: [size, position]; the floor is drawn separately. */
const WALLS: [[number, number, number], [number, number, number]][] = [
  [[TRAY_W, TRAY_H, WALL], [0, TRAY_H / 2, -TRAY_D / 2 + WALL / 2]],
  [[TRAY_W, TRAY_H, WALL], [0, TRAY_H / 2, TRAY_D / 2 - WALL / 2]],
  [[WALL, TRAY_H, TRAY_D - 2 * WALL], [-TRAY_W / 2 + WALL / 2, TRAY_H / 2, 0]],
  [[WALL, TRAY_H, TRAY_D - 2 * WALL], [TRAY_W / 2 - WALL / 2, TRAY_H / 2, 0]],
  [[WALL, TRAY_H - 0.01, TRAY_D - 2 * WALL], [DIVIDER_X, (TRAY_H - 0.01) / 2, 0]],
];

/**
 * Accessory organizer: a low open tray with a divider; on the left a screw-in ND filter lying flat and a cage top
 * handle, on the right a memory-card case with two cards. Origin at the bottom, on the slot centre (the shape is not
 * exactly symmetric; MODEL_BOUNDS holds the symmetric extent).
 */
export function AccessoryModel() {
  return (
    <group>
      <mesh position={[0, FLOOR / 2, 0]} material={MAT.rubber} castShadow receiveShadow>
        <boxGeometry args={[TRAY_W, FLOOR, TRAY_D]} />
      </mesh>
      {WALLS.map(([size, position]) => (
        <mesh key={position.join(':')} position={position} material={MAT.rubber} castShadow>
          <boxGeometry args={size} />
          <Ed light />
        </mesh>
      ))}
      <mesh position={[-TRAY_W / 2 + 0.05, TRAY_H - 0.006, TRAY_D / 2 + 0.0005]} material={MAT.accent}>
        <boxGeometry args={[0.05, 0.006, 0.001]} />
      </mesh>

      {/* ND filter lying flat, front left. */}
      <group position={[-0.075, FLOOR, 0.042]}>
        <mesh position={[0, 0.005, 0]} material={MAT.metal} castShadow>
          <cylinderGeometry args={[0.041, 0.041, 0.01, 40]} />
          <Ed />
        </mesh>
        <mesh position={[0, 0.0101, 0]} material={MAT.glass}>
          <cylinderGeometry args={[0.035, 0.035, 0.0005, 40]} />
        </mesh>
        <mesh position={[0, 0.0085, 0]} material={MAT.accent}>
          <cylinderGeometry args={[0.0412, 0.0412, 0.0025, 40]} />
        </mesh>
      </group>

      {/* Cage top handle standing upright along x, back left. */}
      <group position={[-0.065, FLOOR, -0.052]}>
        <RoundedBox args={[0.13, 0.02, 0.024]} radius={0.008} smoothness={2} position={[0, 0.054, 0]} material={MAT.rubber} castShadow>
          <Ed />
        </RoundedBox>
        {[-1, 1].map((s) => (
          <RoundedBox key={s} args={[0.018, 0.046, 0.024]} radius={0.005} smoothness={2} position={[s * 0.052, 0.023, 0]} material={MAT.body} castShadow>
            <Ed />
          </RoundedBox>
        ))}
      </group>

      {/* Memory-card case lying in the right compartment, two cards standing behind it. */}
      <group position={[(DIVIDER_X + TRAY_W / 2) / 2, FLOOR, 0.025]}>
        <RoundedBox args={[0.068, 0.016, 0.1]} radius={0.005} smoothness={2} position={[0, 0.008, 0]} material={MAT.body} castShadow>
          <Ed />
        </RoundedBox>
        <mesh position={[0, 0.0162, 0.035]} material={MAT.accent}>
          <boxGeometry args={[0.03, 0.001, 0.012]} />
        </mesh>
      </group>
      {[-0.022, 0.012].map((dx) => (
        <mesh key={dx} position={[(DIVIDER_X + TRAY_W / 2) / 2 + dx, FLOOR + 0.016, -0.066]} rotation={[-0.15, 0, 0]} material={MAT.metal} castShadow>
          <boxGeometry args={[0.024, 0.032, 0.0021]} />
        </mesh>
      ))}
    </group>
  );
}
