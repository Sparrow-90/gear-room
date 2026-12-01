import { Ed } from './outline';
import { knurl, lathe, MAT } from './parts';

const BODY = lathe([[0, 0], [0.05, 0], [0.07, 0.012], [0.075, 0.03], [0.075, 0.268], [0.082, 0.28], [0.09, 0.298], [0.09, 0.31], [0.072, 0.31], [0.066, 0.3], [0, 0.3]]);
const ZOOM = knurl(0.081, 0.085, 48, 0.005);
const FOCUS = knurl(0.079, 0.045, 48, 0.004);

/** Zoom lens standing on its mount: turned barrel, ribbed zoom and focus rings, switch block, accent ring, front element. Origin at the bottom, on the slot centre (the shape is not exactly symmetric; MODEL_BOUNDS holds the symmetric extent). */
export function LensModel() {
  return (
    <group>
      <mesh position={[0, 0.005, 0]} material={MAT.metal}>
        <cylinderGeometry args={[0.052, 0.054, 0.01, 40]} />
      </mesh>
      <mesh geometry={BODY} position={[0, 0.006, 0]} material={MAT.body} castShadow>
        <Ed />
      </mesh>
      <mesh geometry={ZOOM} position={[0, 0.115, 0]} material={MAT.rubber} />
      <mesh geometry={FOCUS} position={[0, 0.215, 0]} material={MAT.rubber} />
      <mesh position={[0.074, 0.17, 0]} material={MAT.body}>
        <boxGeometry args={[0.016, 0.04, 0.03]} />
        <Ed />
      </mesh>
      <mesh position={[0, 0.262, 0]} material={MAT.accent}>
        <cylinderGeometry args={[0.0757, 0.0757, 0.005, 40]} />
      </mesh>
      <mesh position={[0, 0.301, 0]} material={MAT.glass}>
        <cylinderGeometry args={[0.067, 0.067, 0.002, 40]} />
      </mesh>
      <mesh position={[0, 0.3025, 0]} material={MAT.metal}>
        <cylinderGeometry args={[0.022, 0.022, 0.001, 24]} />
      </mesh>
    </group>
  );
}
