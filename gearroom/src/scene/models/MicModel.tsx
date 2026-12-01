import { RoundedBox } from '@react-three/drei';
import { Ed } from './outline';
import { MAT } from './parts';

const SLOTS = [-0.04, -0.01, 0.02, 0.05, 0.08, 0.11, 0.14];
const CRADLES = [-0.08, 0.07];

/** Shotgun microphone (NTG-like) in a shock mount, lying along local x: tube with interference slots, XLR tail, two elastic cradles on a rail. Origin at the bottom, on the slot centre (the shape is not exactly symmetric; MODEL_BOUNDS holds the symmetric extent). */
export function MicModel() {
  return (
    <group>
      <group position={[0.01, 0.075, 0]} rotation={[0, 0, Math.PI / 2]}>
        <mesh material={MAT.body} castShadow>
          <cylinderGeometry args={[0.026, 0.026, 0.3, 32]} />
          <Ed />
        </mesh>
        <mesh position={[0, -0.15, 0]} material={MAT.body}>
          <sphereGeometry args={[0.026, 32, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        </mesh>
        <mesh position={[0, 0.17, 0]} material={MAT.metal}>
          <cylinderGeometry args={[0.022, 0.024, 0.04, 32]} />
        </mesh>
        <mesh position={[0, 0.125, 0]} material={MAT.accent}>
          <cylinderGeometry args={[0.0265, 0.0265, 0.004, 32]} />
        </mesh>
      </group>
      {SLOTS.map((x) => [-1, 1].map((side) => (
        <mesh key={`${x}${side}`} position={[-x, 0.075 + 0.019, side * 0.017]} rotation={[side * 0.73, 0, 0]} material={MAT.glass}>
          <boxGeometry args={[0.018, 0.003, 0.006]} />
        </mesh>
      )))}
      {CRADLES.map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 0.075, 0]} rotation={[0, Math.PI / 2, 0]} material={MAT.rubber}>
            <torusGeometry args={[0.042, 0.004, 8, 32]} />
          </mesh>
          <mesh position={[0, 0.026, 0]} material={MAT.body}>
            <boxGeometry args={[0.012, 0.012, 0.09]} />
          </mesh>
        </group>
      ))}
      <RoundedBox args={[0.22, 0.02, 0.04]} radius={0.006} smoothness={2} position={[0, 0.01, 0]} material={MAT.body} castShadow>
        <Ed />
      </RoundedBox>
    </group>
  );
}
