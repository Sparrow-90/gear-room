import { RoundedBox } from '@react-three/drei';
import { Ed } from './outline';
import { extrude, knurl, lathe, MAT } from './parts';

const HUMP = extrude([[-0.055, 0], [0.055, 0], [0.034, 0.05], [-0.034, 0.05]], 0.07, 0.005);
const DIAL = knurl(0.019, 0.016, 18, 0.003);
const LENS_BODY = lathe([[0, 0], [0.058, 0], [0.062, 0.008], [0.062, 0.03], [0.066, 0.034], [0.066, 0.13], [0.07, 0.136], [0.07, 0.15], [0.056, 0.15], [0.05, 0.146], [0, 0.146]]);
const LENS_RING = knurl(0.071, 0.05, 40, 0.004);

/** Mirrorless body (FX3/A7-like): body, rubber grip, viewfinder hump, dials, rear screen and a mounted zoom lens facing +z. Origin at the bottom, on the slot centre (the shape is not exactly symmetric; MODEL_BOUNDS holds the symmetric extent). */
export function CameraModel() {
  return (
    <group>
      <RoundedBox args={[0.24, 0.15, 0.08]} radius={0.014} smoothness={3} position={[-0.03, 0.085, -0.07]} material={MAT.body} castShadow>
        <Ed />
      </RoundedBox>
      <RoundedBox args={[0.075, 0.155, 0.12]} radius={0.03} smoothness={3} position={[0.115, 0.0825, -0.05]} material={MAT.rubber} castShadow>
        <Ed />
      </RoundedBox>
      <mesh geometry={HUMP} position={[-0.04, 0.159, -0.075]} material={MAT.body} castShadow>
        <Ed />
      </mesh>
      <RoundedBox args={[0.064, 0.042, 0.026]} radius={0.01} smoothness={2} position={[-0.04, 0.186, -0.118]} material={MAT.rubber} />
      <mesh position={[-0.045, 0.08, -0.111]} material={MAT.glass}>
        <boxGeometry args={[0.15, 0.1, 0.006]} />
        <Ed />
      </mesh>
      <mesh geometry={DIAL} position={[0.06, 0.168, -0.085]} material={MAT.metal} />
      <mesh geometry={DIAL} position={[-0.115, 0.168, -0.08]} material={MAT.metal} />
      <mesh position={[0.118, 0.163, -0.02]} material={MAT.accent}>
        <cylinderGeometry args={[0.011, 0.011, 0.008, 16]} />
      </mesh>
      <group position={[-0.03, 0.085, -0.03]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh material={MAT.metal} position={[0, 0.003, 0]}>
          <cylinderGeometry args={[0.064, 0.064, 0.008, 40]} />
        </mesh>
        <mesh geometry={LENS_BODY} position={[0, 0.006, 0]} material={MAT.body} castShadow>
          <Ed />
        </mesh>
        <mesh geometry={LENS_RING} position={[0, 0.095, 0]} material={MAT.rubber} />
        <mesh position={[0, 0.142, 0]} material={MAT.accent}>
          <cylinderGeometry args={[0.0705, 0.0705, 0.004, 40]} />
        </mesh>
        <mesh position={[0, 0.151, 0]} material={MAT.glass}>
          <sphereGeometry args={[0.05, 32, 8, 0, Math.PI * 2, 0, 0.5]} />
        </mesh>
      </group>
    </group>
  );
}
