import { COLORS } from '../layout';

const KNOBS = [-0.06, -0.02, 0.02, 0.06];

/** Stylised field audio recorder: low box body, screen on top, a row of gain knobs, record button. Origin at bottom centre. */
export function RecorderModel() {
  return (
    <group>
      <mesh position={[0, 0.04, 0]} castShadow>
        <boxGeometry args={[0.2, 0.08, 0.15]} />
        <meshStandardMaterial color={COLORS.gear} roughness={0.6} />
      </mesh>
      <mesh position={[-0.03, 0.082, -0.025]}>
        <boxGeometry args={[0.1, 0.004, 0.06]} />
        <meshStandardMaterial color={COLORS.gearMetal} roughness={0.2} metalness={0.4} />
      </mesh>
      {KNOBS.map((x) => (
        <mesh key={x} position={[x, 0.05, 0.08]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.02, 12]} />
          <meshStandardMaterial color={COLORS.gearSoft} roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0.065, 0.088, -0.025]}>
        <cylinderGeometry args={[0.014, 0.014, 0.012, 14]} />
        <meshBasicMaterial color={COLORS.accent} />
      </mesh>
    </group>
  );
}
