import { RoundedBox } from '@react-three/drei';
import { Ed } from './outline';
import { extrude, MAT } from './parts';

const VPLATE = extrude([[-0.035, 0.0], [0.035, 0.0], [0.022, 0.1], [-0.022, 0.1]], 0.01, 0.002);
const BARS = [-0.03, -0.01, 0.01, 0.03];

function VMount({ x }: { x: number }) {
  return (
    <group position={[x, 0, 0.005]}>
      <RoundedBox args={[0.12, 0.19, 0.06]} radius={0.012} smoothness={3} position={[0, 0.095, 0]} material={MAT.body} castShadow>
        <Ed />
      </RoundedBox>
      <mesh geometry={VPLATE} position={[0, 0.045, -0.035]} material={MAT.metal} />
      <RoundedBox args={[0.124, 0.025, 0.064]} radius={0.008} smoothness={2} position={[0, 0.19, 0]} material={MAT.rubber} />
      <mesh position={[0.035, 0.204, 0]} material={MAT.metal}>
        <boxGeometry args={[0.022, 0.006, 0.012]} />
      </mesh>
      {BARS.map((bx, i) => (
        <mesh key={bx} position={[bx, 0.155, 0.031]} material={i === BARS.length - 1 ? MAT.rubber : MAT.accent}>
          <boxGeometry args={[0.016, 0.006, 0.003]} />
        </mesh>
      ))}
      <mesh position={[0, 0.09, 0.0305]} material={MAT.glass}>
        <boxGeometry args={[0.08, 0.07, 0.002]} />
      </mesh>
    </group>
  );
}

/** Pair of V-mount batteries standing upright: brick, rubber top cap, D-tap, V plate on the back, charge LED bars. Origin at the bottom, on the slot centre (the shape is not exactly symmetric; MODEL_BOUNDS holds the symmetric extent). */
export function BatteryModel() {
  return (
    <group>
      <VMount x={-0.07} />
      <VMount x={0.07} />
    </group>
  );
}
