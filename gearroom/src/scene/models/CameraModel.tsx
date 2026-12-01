import { COLORS } from '../layout';

/** Stylised cinema-style body (FX3-like): box body, grip, lens barrel facing +z. Origin at bottom centre. */
export function CameraModel() {
  return (
    <group>
      <mesh position={[0, 0.09, -0.04]} castShadow>
        <boxGeometry args={[0.3, 0.18, 0.16]} />
        <meshStandardMaterial color={COLORS.gear} roughness={0.6} />
      </mesh>
      <mesh position={[0.12, 0.08, 0.05]} castShadow>
        <boxGeometry args={[0.07, 0.16, 0.04]} />
        <meshStandardMaterial color={COLORS.gearSoft} roughness={0.8} />
      </mesh>
      <mesh position={[-0.03, 0.09, 0.07]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.075, 0.075, 0.1, 24]} />
        <meshStandardMaterial color={COLORS.gear} roughness={0.5} />
      </mesh>
      <mesh position={[-0.03, 0.09, 0.122]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.06, 0.06, 0.005, 24]} />
        <meshStandardMaterial color={COLORS.gearMetal} roughness={0.3} metalness={0.4} />
      </mesh>
      <mesh position={[0.08, 0.19, -0.06]}>
        <cylinderGeometry args={[0.015, 0.015, 0.02, 12]} />
        <meshBasicMaterial color={COLORS.accent} />
      </mesh>
    </group>
  );
}
