import { COLORS } from '../layout';

/** Leg offsets [y, z] of the three folded legs, bundled around the centre column. */
const LEGS: [number, number][] = [[0.02, -0.03], [0.02, 0.03], [0.06, 0]];

/** Stylised folded tripod lying on its side along local x: three legs, leg locks, head and pan handle. Origin at bottom centre. */
export function TripodModel() {
  return (
    <group>
      {LEGS.map(([y, z]) => (
        <mesh key={`${y}:${z}`} position={[-0.04, y, z]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.018, 0.014, 0.32, 12]} />
          <meshStandardMaterial color={COLORS.gear} roughness={0.5} />
        </mesh>
      ))}
      {/* leg locks */}
      <mesh position={[-0.05, 0.055, 0]} castShadow>
        <boxGeometry args={[0.03, 0.1, 0.1]} />
        <meshStandardMaterial color={COLORS.gearSoft} roughness={0.8} />
      </mesh>
      {/* head: spider + fluid head + plate */}
      <mesh position={[0.15, 0.06, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.05, 0.05, 0.06, 16]} />
        <meshStandardMaterial color={COLORS.gear} roughness={0.6} />
      </mesh>
      <mesh position={[0.195, 0.06, 0]} castShadow>
        <boxGeometry args={[0.03, 0.11, 0.1]} />
        <meshStandardMaterial color={COLORS.gearMetal} roughness={0.4} metalness={0.3} />
      </mesh>
      {/* pan handle folded along the legs */}
      <mesh position={[0.02, 0.12, -0.05]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.009, 0.009, 0.26, 10]} />
        <meshStandardMaterial color={COLORS.gearSoft} roughness={0.7} />
      </mesh>
      <mesh position={[-0.125, 0.12, -0.05]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.011, 0.011, 0.035, 10]} />
        <meshBasicMaterial color={COLORS.accent} />
      </mesh>
    </group>
  );
}
