import { RoundedBox } from '@react-three/drei';
import { Ed } from './outline';
import { MAT } from './parts';

const COILS = [0.006, 0.017, 0.028];

/** Accessory kit: coiled XLR cable with plugs, a screw-in ND filter and a cage top handle. Origin at the bottom, on the slot centre (the shape is not exactly symmetric; MODEL_BOUNDS holds the symmetric extent). */
export function AccessoryModel() {
  return (
    <group>
      <group position={[-0.09, 0, 0]}>
        {COILS.map((y, i) => (
          <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, i * 0.4]} material={MAT.body} castShadow>
            <torusGeometry args={[0.065 - i * 0.003, 0.0055, 8, 40]} />
          </mesh>
        ))}
        <mesh position={[0.055, 0.032, 0.05]} rotation={[0, 0.7, Math.PI / 2]} material={MAT.metal}>
          <cylinderGeometry args={[0.011, 0.011, 0.045, 16]} />
        </mesh>
        <mesh position={[-0.07, 0.012, -0.03]} rotation={[0, -0.4, Math.PI / 2]} material={MAT.metal}>
          <cylinderGeometry args={[0.011, 0.011, 0.045, 16]} />
        </mesh>
      </group>
      <group position={[0.08, 0, 0.045]}>
        <mesh position={[0, 0.006, 0]} material={MAT.metal} castShadow>
          <cylinderGeometry args={[0.052, 0.052, 0.012, 40]} />
          <Ed />
        </mesh>
        <mesh position={[0, 0.0125, 0]} material={MAT.glass}>
          <cylinderGeometry args={[0.045, 0.045, 0.002, 40]} />
        </mesh>
        <mesh position={[0, 0.0105, 0]} material={MAT.accent}>
          <cylinderGeometry args={[0.0525, 0.0525, 0.003, 40]} />
        </mesh>
      </group>
      <group position={[0.08, 0, -0.07]}>
        <RoundedBox args={[0.13, 0.022, 0.026]} radius={0.009} smoothness={2} position={[0, 0.058, 0]} material={MAT.rubber} castShadow>
          <Ed />
        </RoundedBox>
        {[-1, 1].map((s) => (
          <RoundedBox key={s} args={[0.018, 0.05, 0.026]} radius={0.005} smoothness={2} position={[s * 0.052, 0.025, 0]} material={MAT.body} castShadow>
            <Ed />
          </RoundedBox>
        ))}
      </group>
    </group>
  );
}
