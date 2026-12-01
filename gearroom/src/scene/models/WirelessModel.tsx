import { RoundedBox } from '@react-three/drei';
import { Ed } from './outline';
import { knurl, MAT } from './parts';

const JACK = knurl(0.008, 0.012, 12, 0.0015);

/** Antenna: thin flexible whip with a rubber base, standing on top of a pack. */
function Antenna({ x, y, length, tilt = 0 }: { x: number; y: number; length: number; tilt?: number }) {
  return (
    <group position={[x, y, 0]} rotation={[0, 0, tilt]}>
      <mesh position={[0, 0.006, 0]} material={MAT.rubber}>
        <cylinderGeometry args={[0.005, 0.006, 0.012, 12]} />
      </mesh>
      <mesh position={[0, 0.012 + length / 2, 0]} material={MAT.body} castShadow>
        <cylinderGeometry args={[0.0022, 0.0028, length, 8]} />
      </mesh>
      <mesh position={[0, 0.012 + length, 0]} material={MAT.body}>
        <sphereGeometry args={[0.0032, 8, 6]} />
      </mesh>
    </group>
  );
}

/** Bodypack transmitter: pack with belt clip, one antenna, locking mic jack, LED; lavalier mic with a coiled cable in front. */
function Transmitter() {
  return (
    <group position={[-0.065, 0, 0]}>
      <RoundedBox args={[0.075, 0.11, 0.03]} radius={0.01} smoothness={3} position={[0, 0.055, 0]} material={MAT.body} castShadow>
        <Ed />
      </RoundedBox>
      <mesh position={[0, 0.06, -0.019]} material={MAT.metal}>
        <boxGeometry args={[0.05, 0.085, 0.004]} />
      </mesh>
      <mesh position={[0, 0.07, 0.0155]} material={MAT.glass}>
        <boxGeometry args={[0.05, 0.03, 0.002]} />
      </mesh>
      <mesh position={[-0.02, 0.098, 0.0155]} material={MAT.accent}>
        <boxGeometry args={[0.008, 0.004, 0.002]} />
      </mesh>
      <mesh geometry={JACK} position={[0.018, 0.116, 0]} material={MAT.metal} />
      <Antenna x={-0.022} y={0.11} length={0.06} tilt={0.08} />
      <group position={[0.005, 0.003, 0.055]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={MAT.body}>
          <torusGeometry args={[0.024, 0.0025, 6, 32]} />
        </mesh>
        <mesh position={[0.022, 0.006, 0.0]} rotation={[0, 0, Math.PI / 2]} material={MAT.body}>
          <cylinderGeometry args={[0.005, 0.005, 0.022, 12]} />
        </mesh>
        <mesh position={[0.036, 0.006, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.metal}>
          <cylinderGeometry args={[0.0055, 0.0055, 0.006, 12]} />
        </mesh>
      </group>
    </group>
  );
}

/** Portable camera receiver: slightly larger pack, two antennas, lit display, shoe mount foot on the back. */
function Receiver() {
  return (
    <group position={[0.06, 0, -0.005]}>
      <RoundedBox args={[0.085, 0.11, 0.034]} radius={0.01} smoothness={3} position={[0, 0.055, 0]} material={MAT.body} castShadow>
        <Ed />
      </RoundedBox>
      <mesh position={[0, 0.07, 0.0175]} material={MAT.light}>
        <boxGeometry args={[0.055, 0.03, 0.002]} />
      </mesh>
      {[-0.015, 0, 0.015].map((x) => (
        <mesh key={x} position={[x, 0.035, 0.0175]} material={MAT.rubber}>
          <boxGeometry args={[0.011, 0.007, 0.003]} />
        </mesh>
      ))}
      <mesh position={[0.03, 0.098, 0.0175]} material={MAT.accent}>
        <boxGeometry args={[0.008, 0.004, 0.002]} />
      </mesh>
      <mesh position={[0, 0.05, -0.021]} material={MAT.metal}>
        <boxGeometry args={[0.03, 0.04, 0.008]} />
      </mesh>
      <Antenna x={-0.03} y={0.11} length={0.07} tilt={0.15} />
      <Antenna x={0.03} y={0.11} length={0.07} tilt={-0.15} />
    </group>
  );
}

/** Wireless lavalier kit ("mikroport"): bodypack transmitter with lav mic and a portable receiver, standing side by side. Origin at the bottom, on the slot centre (the shape is not exactly symmetric; MODEL_BOUNDS holds the symmetric extent). */
export function WirelessModel() {
  // Real packs are ~9 cm tall; scaled up like the other stylised models so they read on the shelf.
  return (
    <group scale={1.4}>
      <Transmitter />
      <Receiver />
    </group>
  );
}
