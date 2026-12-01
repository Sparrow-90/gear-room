import { COLORS } from '../layout';

const PACKS = [-0.08, 0.08];

/** Stylised pair of V-mount batteries standing upright: brick, top cap, mount plate, charge LED strip. Origin at bottom centre. */
export function BatteryModel() {
  return (
    <group>
      {PACKS.map((x, i) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 0.095, 0]} castShadow>
            <boxGeometry args={[0.13, 0.19, 0.08]} />
            <meshStandardMaterial color={COLORS.gear} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.2, 0]}>
            <boxGeometry args={[0.12, 0.02, 0.07]} />
            <meshStandardMaterial color={COLORS.gearSoft} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.1, -0.045]}>
            <boxGeometry args={[0.08, 0.12, 0.01]} />
            <meshStandardMaterial color={COLORS.gearMetal} roughness={0.4} metalness={0.3} />
          </mesh>
          {i === 0 && (
            <mesh position={[0, 0.16, 0.041]}>
              <boxGeometry args={[0.06, 0.008, 0.004]} />
              <meshBasicMaterial color={COLORS.accent} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}
