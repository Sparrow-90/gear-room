import { RoundedBox } from '@react-three/drei';
import { DoubleSide } from 'three';
import { Ed } from './outline';
import { lathe, MAT } from './parts';

const REFLECTOR = lathe([[0.062, 0], [0.075, 0.02], [0.1, 0.07], [0.118, 0.11]], 48);
const REFLECTOR_MAT = MAT.metal.clone();
REFLECTOR_MAT.side = DoubleSide;
const FINS = [-0.055, -0.04, -0.025, -0.01, 0.005];

/** COB light head in a yoke: finned cylindrical body, Bowens ring, open reflector facing +z, rear control box. Origin at the bottom, on the slot centre (the shape is not exactly symmetric; MODEL_BOUNDS holds the symmetric extent). */
export function LightModel() {
  return (
    <group>
      <group position={[0, 0.17, -0.03]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh material={MAT.body} castShadow>
          <cylinderGeometry args={[0.068, 0.068, 0.14, 40]} />
          <Ed />
        </mesh>
        {FINS.map((y) => (
          <mesh key={y} position={[0, y, 0]} material={MAT.rubber}>
            <cylinderGeometry args={[0.075, 0.075, 0.006, 40]} />
          </mesh>
        ))}
        <mesh position={[0, 0.075, 0]} material={MAT.metal}>
          <cylinderGeometry args={[0.07, 0.07, 0.012, 40]} />
        </mesh>
        <mesh geometry={REFLECTOR} position={[0, 0.08, 0]} material={REFLECTOR_MAT} castShadow />
        <mesh position={[0, 0.083, 0]} material={MAT.light}>
          <cylinderGeometry args={[0.03, 0.03, 0.004, 32]} />
        </mesh>
      </group>
      <RoundedBox args={[0.1, 0.07, 0.03]} radius={0.008} smoothness={2} position={[0, 0.17, -0.115]} material={MAT.body}>
        <Ed />
      </RoundedBox>
      <mesh position={[0.02, 0.18, -0.131]} material={MAT.accent}>
        <boxGeometry args={[0.012, 0.012, 0.003]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 0.088, 0.11, -0.03]} material={MAT.body} castShadow>
            <boxGeometry args={[0.012, 0.14, 0.03]} />
            <Ed />
          </mesh>
          <mesh position={[s * 0.1, 0.17, -0.03]} rotation={[0, 0, Math.PI / 2]} material={MAT.metal}>
            <cylinderGeometry args={[0.016, 0.016, 0.014, 20]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.046, -0.03]} material={MAT.body} castShadow>
        <boxGeometry args={[0.188, 0.012, 0.03]} />
        <Ed />
      </mesh>
      <mesh position={[0, 0.02, -0.03]} material={MAT.metal}>
        <cylinderGeometry args={[0.014, 0.018, 0.04, 20]} />
      </mesh>
    </group>
  );
}
