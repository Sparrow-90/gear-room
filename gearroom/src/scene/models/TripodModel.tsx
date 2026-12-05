import { RoundedBox } from '@react-three/drei';
import { Ed } from './outline';
import { knurl, lathe, MAT } from './parts';

/** Heights (y, from the feet up) of the folded video tripod: leg lock, top of the legs, bowl casting, head, camera plate. */
const LOCK_Y = 0.36;
const HIP_Y = 0.655;
const CASTING_Y = 0.672;
const HEAD_Y = 0.77;
const PLATE_TOP = 0.85;
/** Legs folded into a near-parallel bundle: distance of each twin-tube leg from the centre, half gap between its two tubes. */
const LEG_R = 0.046;
const TUBE_GAP = 0.013;
/** One leg faces the front (+z); the pan bar folds down at the back (-z), between the two rear legs. */
const LEG_ANGLES = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
const UPPER_R = 0.0085;
const LOWER_R = 0.0065;
const PAN_Z = -0.082;
const PAN_TOP = HEAD_Y - 0.01;
const PAN_LEN = 0.36;

/** 75 mm bowl on top of the leg casting, levelling ball and its lock under it. */
const BOWL = lathe([[0, 0], [0.045, 0.002], [0.056, 0.014], [0.058, 0.024], [0, 0.024]], 32);
const DRAG_KNOB = knurl(0.016, 0.014, 14, 0.002);

/** One twin-tube leg along local +z: carbon upper tubes, a lever lock, thinner alloy lower tubes, rubber foot, hinge at the top. */
function Leg() {
  const upper = HIP_Y - LOCK_Y;
  const lower = LOCK_Y - 0.02;
  return (
    <group position={[0, 0, LEG_R]}>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * TUBE_GAP, 0, 0]}>
          <mesh position={[0, LOCK_Y + upper / 2, 0]} material={MAT.body} castShadow>
            <cylinderGeometry args={[UPPER_R, UPPER_R, upper, 12]} />
            <Ed />
          </mesh>
          <mesh position={[0, 0.02 + lower / 2, 0]} material={MAT.metal} castShadow>
            <cylinderGeometry args={[LOWER_R, LOWER_R, lower, 10]} />
          </mesh>
        </group>
      ))}
      {/* Lever lock clamping both tubes, with the lever folded flat on the outside. */}
      <mesh position={[0, LOCK_Y, 0]} material={MAT.rubber} castShadow>
        <boxGeometry args={[2 * TUBE_GAP + 0.024, 0.05, 0.026]} />
        <Ed />
      </mesh>
      <mesh position={[0, LOCK_Y + 0.005, 0.016]} material={MAT.body}>
        <boxGeometry args={[0.016, 0.045, 0.006]} />
      </mesh>
      {/* Hip hinge under the casting and the foot. */}
      <mesh position={[0, HIP_Y + 0.006, -0.004]} material={MAT.body} castShadow>
        <boxGeometry args={[2 * TUBE_GAP + 0.022, 0.03, 0.03]} />
        <Ed />
      </mesh>
      <mesh position={[0, 0.013, 0]} material={MAT.rubber}>
        <boxGeometry args={[2 * TUBE_GAP + 0.018, 0.026, 0.022]} />
      </mesh>
    </group>
  );
}

/**
 * Full-size folded video tripod standing upright in a box compartment: three twin-tube legs closed into a bundle, leg
 * casting with a 75 mm bowl, fluid head with tilt and drag knobs, quick-release camera plate on top and the pan bar
 * swung down along the back legs. Origin at the bottom (the feet), on the compartment centre; about 0.85 m tall
 * (STAND_BOUNDS.tripod).
 */
export function TripodModel() {
  return (
    <group>
      {LEG_ANGLES.map((a) => (
        <group key={a} rotation={[0, a, 0]}>
          <Leg />
        </group>
      ))}
      {/* Leg casting and bowl. */}
      <mesh position={[0, CASTING_Y, 0]} material={MAT.body} castShadow>
        <cylinderGeometry args={[0.06, 0.05, 0.03, 32]} />
        <Ed />
      </mesh>
      <mesh geometry={BOWL} position={[0, CASTING_Y + 0.015, 0]} material={MAT.metal} />
      <mesh position={[0, CASTING_Y - 0.03, 0]} material={MAT.body}>
        <cylinderGeometry args={[0.012, 0.012, 0.04, 12]} />
      </mesh>
      {/* Fluid head: pan base, body with the tilt drum, knobs on both sides. */}
      <mesh position={[0, HEAD_Y - 0.052, 0]} material={MAT.body} castShadow>
        <cylinderGeometry args={[0.046, 0.05, 0.026, 32]} />
        <Ed />
      </mesh>
      <mesh position={[0, HEAD_Y - 0.036, 0]} material={MAT.accent}>
        <cylinderGeometry args={[0.0465, 0.0465, 0.005, 32]} />
      </mesh>
      <RoundedBox args={[0.088, 0.07, 0.084]} radius={0.016} smoothness={3} position={[0, HEAD_Y, 0]} material={MAT.body} castShadow>
        <Ed />
      </RoundedBox>
      <mesh position={[0, HEAD_Y + 0.004, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.body} castShadow>
        <cylinderGeometry args={[0.03, 0.03, 0.1, 24]} />
        <Ed />
      </mesh>
      <mesh geometry={DRAG_KNOB} position={[0.06, HEAD_Y + 0.004, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.rubber} />
      <mesh geometry={DRAG_KNOB} position={[-0.06, HEAD_Y + 0.004, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.rubber} />
      <mesh position={[0.07, HEAD_Y + 0.004, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.metal}>
        <cylinderGeometry args={[0.006, 0.006, 0.006, 12]} />
      </mesh>
      {/* Quick-release clamp and the long camera plate. */}
      <mesh position={[0, PLATE_TOP - 0.02, 0]} material={MAT.body} castShadow>
        <boxGeometry args={[0.07, 0.018, 0.09]} />
        <Ed />
      </mesh>
      <mesh position={[0, PLATE_TOP - 0.006, 0.006]} material={MAT.metal} castShadow>
        <boxGeometry args={[0.05, 0.012, 0.13]} />
      </mesh>
      {/* Pan bar: clamp rosette on the back of the head, bar swung down along the back legs, rubber grip at the end. */}
      <mesh position={[0, PAN_TOP, PAN_Z + 0.03]} rotation={[Math.PI / 2, 0, 0]} material={MAT.body}>
        <cylinderGeometry args={[0.016, 0.016, 0.03, 16]} />
      </mesh>
      <mesh position={[0, PAN_TOP - PAN_LEN / 2 + 0.008, PAN_Z]} material={MAT.metal} castShadow>
        <cylinderGeometry args={[0.0075, 0.0075, PAN_LEN, 12]} />
        <Ed />
      </mesh>
      <mesh position={[0, PAN_TOP + 0.008, PAN_Z + 0.008]} rotation={[Math.PI / 4, 0, 0]} material={MAT.metal}>
        <cylinderGeometry args={[0.0075, 0.0075, 0.024, 12]} />
      </mesh>
      <mesh position={[0, PAN_TOP - PAN_LEN + 0.06, PAN_Z]} material={MAT.rubber} castShadow>
        <cylinderGeometry args={[0.011, 0.011, 0.11, 14]} />
        <Ed />
      </mesh>
    </group>
  );
}
