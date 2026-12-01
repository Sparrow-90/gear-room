import { COLORS } from '../layout';

/** Stylised accessory kit: a coiled cable, an adapter block and a filter pouch. Origin at bottom centre. */
export function AccessoryModel() {
  return (
    <group>
      <mesh position={[-0.07, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.08, 0.018, 8, 24]} />
        <meshStandardMaterial color={COLORS.gear} roughness={0.7} />
      </mesh>
      <mesh position={[-0.07, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.06, 0.016, 8, 24]} />
        <meshStandardMaterial color={COLORS.gearSoft} roughness={0.7} />
      </mesh>
      <mesh position={[0.11, 0.03, -0.04]} castShadow>
        <boxGeometry args={[0.1, 0.06, 0.12]} />
        <meshStandardMaterial color={COLORS.gearSoft} roughness={0.9} />
      </mesh>
      <mesh position={[0.12, 0.025, 0.07]} castShadow>
        <boxGeometry args={[0.06, 0.05, 0.06]} />
        <meshStandardMaterial color={COLORS.gear} roughness={0.5} />
      </mesh>
      <mesh position={[0.12, 0.025, 0.105]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.012, 12]} />
        <meshBasicMaterial color={COLORS.accent} />
      </mesh>
    </group>
  );
}
