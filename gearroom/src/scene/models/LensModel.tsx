import { COLORS } from '../layout';

const RINGS = [0.08, 0.15, 0.22];

/** Stylised zoom lens standing on its mount: barrel, grip rings, front element. Origin at bottom centre. */
export function LensModel() {
  return (
    <group>
      <mesh position={[0, 0.15, 0]} castShadow>
        <cylinderGeometry args={[0.085, 0.08, 0.3, 28]} />
        <meshStandardMaterial color={COLORS.gear} roughness={0.55} />
      </mesh>
      {RINGS.map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <cylinderGeometry args={[0.092, 0.092, 0.035, 28]} />
          <meshStandardMaterial color={COLORS.gearSoft} roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 0.27, 0]}>
        <cylinderGeometry args={[0.087, 0.087, 0.006, 28]} />
        <meshBasicMaterial color={COLORS.accent} />
      </mesh>
      <mesh position={[0, 0.301, 0]}>
        <cylinderGeometry args={[0.065, 0.065, 0.004, 28]} />
        <meshStandardMaterial color={COLORS.gearMetal} roughness={0.2} metalness={0.5} />
      </mesh>
    </group>
  );
}
