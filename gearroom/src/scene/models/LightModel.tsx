import { COLORS } from '../layout';

const FINS = [-0.06, -0.02, 0.02, 0.06];

/** Stylised COB light head in its yoke: box body with cooling fins, round reflector mount facing +z. Origin at bottom centre. */
export function LightModel() {
  return (
    <group>
      {/* yoke: foot plate and two side arms */}
      <mesh position={[0, 0.01, 0]} castShadow>
        <boxGeometry args={[0.24, 0.02, 0.12]} />
        <meshStandardMaterial color={COLORS.gearSoft} roughness={0.8} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.115, 0.08, 0]} castShadow>
          <boxGeometry args={[0.02, 0.14, 0.04]} />
          <meshStandardMaterial color={COLORS.gearSoft} roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 0.15, -0.03]} castShadow>
        <boxGeometry args={[0.2, 0.2, 0.18]} />
        <meshStandardMaterial color={COLORS.gear} roughness={0.6} />
      </mesh>
      {FINS.map((x) => (
        <mesh key={x} position={[x, 0.265, -0.03]}>
          <boxGeometry args={[0.012, 0.03, 0.16]} />
          <meshStandardMaterial color={COLORS.gearSoft} roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 0.15, 0.1]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.08, 0.08, 20]} />
        <meshStandardMaterial color={COLORS.gear} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.15, 0.142]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.065, 0.065, 0.005, 20]} />
        <meshStandardMaterial color={COLORS.gearMetal} roughness={0.3} metalness={0.4} />
      </mesh>
      <mesh position={[0.07, 0.22, 0.061]}>
        <boxGeometry args={[0.03, 0.012, 0.004]} />
        <meshBasicMaterial color={COLORS.accent} />
      </mesh>
    </group>
  );
}
