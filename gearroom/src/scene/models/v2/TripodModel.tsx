import { RoundedBox } from '@react-three/drei';
import { Ed, MAT } from './parts';

/** Leg offsets [y, z] of the three folded legs. */
const LEGS: [number, number][] = [[0.03, -0.028], [0.03, 0.028], [0.078, 0]];

/** Folded video tripod lying along local x: fluid head with bowl and pan bar, three two-section legs with clamps and feet. Origin at bottom centre. */
export function TripodModel() {
  return (
    <group>
      {LEGS.map(([y, z]) => (
        <group key={`${y}${z}`} position={[0, y, z]} rotation={[0, 0, Math.PI / 2]}>
          <mesh position={[0, 0.03, 0]} material={MAT.body} castShadow>
            <cylinderGeometry args={[0.013, 0.013, 0.2, 16]} />
            <Ed />
          </mesh>
          <mesh position={[0, -0.13, 0]} material={MAT.metal}>
            <cylinderGeometry args={[0.009, 0.009, 0.14, 16]} />
          </mesh>
          <mesh position={[0, -0.075, 0]} material={MAT.rubber}>
            <cylinderGeometry args={[0.017, 0.017, 0.022, 16]} />
          </mesh>
          <mesh position={[0, 0.07, 0]} material={MAT.rubber}>
            <cylinderGeometry args={[0.016, 0.016, 0.05, 16]} />
          </mesh>
          <mesh position={[0, -0.21, 0]} material={MAT.rubber}>
            <cylinderGeometry args={[0.011, 0.006, 0.02, 16]} />
          </mesh>
        </group>
      ))}
      <RoundedBox args={[0.03, 0.1, 0.09]} radius={0.01} smoothness={2} position={[-0.145, 0.055, 0]} material={MAT.body} castShadow>
        <Ed />
      </RoundedBox>
      <mesh position={[-0.168, 0.06, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.metal}>
        <cylinderGeometry args={[0.035, 0.03, 0.016, 32]} />
      </mesh>
      <RoundedBox args={[0.04, 0.07, 0.07]} radius={0.012} smoothness={2} position={[-0.195, 0.06, 0]} material={MAT.body} castShadow>
        <Ed />
      </RoundedBox>
      <mesh position={[-0.2, 0.06, 0.042]} rotation={[Math.PI / 2, 0, 0]} material={MAT.accent}>
        <cylinderGeometry args={[0.011, 0.011, 0.012, 16]} />
      </mesh>
      <mesh position={[-0.02, 0.118, 0.045]} rotation={[0, 0, Math.PI / 2]} material={MAT.metal}>
        <cylinderGeometry args={[0.007, 0.007, 0.32, 12]} />
      </mesh>
      <mesh position={[0.08, 0.118, 0.045]} rotation={[0, 0, Math.PI / 2]} material={MAT.rubber}>
        <cylinderGeometry args={[0.011, 0.011, 0.09, 16]} />
      </mesh>
    </group>
  );
}
