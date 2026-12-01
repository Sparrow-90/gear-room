import { RoundedBox } from '@react-three/drei';
import { Ed } from './outline';
import { knurl, MAT } from './parts';

const KNOB = knurl(0.009, 0.012, 14, 0.002);
const BUTTONS = [-0.025, -0.008, 0.008, 0.025];

/** Handheld audio recorder (H5/H6-like) lying face up: body, X/Y capsule pair, screen, buttons, side gain knobs, record button. Origin at the bottom, on the slot centre (the shape is not exactly symmetric; MODEL_BOUNDS holds the symmetric extent). */
export function RecorderModel() {
  return (
    <group>
      <RoundedBox args={[0.105, 0.04, 0.15]} radius={0.014} smoothness={3} position={[0, 0.02, 0.025]} material={MAT.body} castShadow>
        <Ed />
      </RoundedBox>
      <RoundedBox args={[0.12, 0.046, 0.035]} radius={0.01} smoothness={2} position={[0, 0.023, -0.065]} material={MAT.rubber} castShadow>
        <Ed />
      </RoundedBox>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.02, 0.025, -0.075]} rotation={[-Math.PI / 2, 0, -s * 0.78]}>
          <mesh position={[0, 0.03, 0]} material={MAT.metal} castShadow>
            <cylinderGeometry args={[0.02, 0.02, 0.055, 24]} />
            <Ed />
          </mesh>
          <mesh position={[0, 0.058, 0]} material={MAT.rubber}>
            <cylinderGeometry args={[0.0205, 0.0205, 0.006, 24]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.0405, -0.01]} material={MAT.glass}>
        <boxGeometry args={[0.07, 0.002, 0.045]} />
      </mesh>
      {BUTTONS.map((x) => (
        <mesh key={x} position={[x, 0.041, 0.035]} material={MAT.rubber}>
          <boxGeometry args={[0.011, 0.004, 0.008]} />
        </mesh>
      ))}
      <mesh position={[0, 0.042, 0.068]} material={MAT.accent}>
        <cylinderGeometry args={[0.009, 0.009, 0.005, 20]} />
      </mesh>
      {[-1, 1].map((s) => [0.0, 0.035].map((z) => (
        <mesh key={`${s}${z}`} geometry={KNOB} position={[s * 0.057, 0.02, z + 0.01]} rotation={[0, 0, Math.PI / 2]} material={MAT.metal} />
      )))}
    </group>
  );
}
