import { COLORS } from '../layout';

/** Stylised shotgun microphone lying on two cradles along local x. Origin at bottom centre. */
export function MicModel() {
  return (
    <group>
      {[-0.14, 0.14].map((x) => (
        <mesh key={x} position={[x, 0.02, 0]} castShadow>
          <boxGeometry args={[0.04, 0.04, 0.12]} />
          <meshStandardMaterial color={COLORS.gearSoft} roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 0.075, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.035, 0.035, 0.5, 20]} />
        <meshStandardMaterial color={COLORS.gear} roughness={0.5} />
      </mesh>
      <mesh position={[0.19, 0.075, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.037, 0.037, 0.12, 20]} />
        <meshStandardMaterial color={COLORS.gearMetal} roughness={0.7} />
      </mesh>
      <mesh position={[-0.2, 0.075, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.037, 0.037, 0.012, 20]} />
        <meshBasicMaterial color={COLORS.accent} />
      </mesh>
    </group>
  );
}
