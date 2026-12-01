import { RoundedBox } from '@react-three/drei';
import { Ed } from './outline';
import { knurl, lathe, MAT } from './parts';

/** Apex height (top casting) and apex radius of the folded tripod, which stands upright in local space. */
const APEX_Y = 0.3;
const APEX_R = 0.03;
/** Total length of the tripod (apex + head + plate); it lies on the shelf along local x. */
const TOTAL_H = APEX_Y + 0.114;
/** Upper (rubber-gripped) leg section length; the lower section covers the rest. */
const UPPER = APEX_Y * 0.55;
/** Legs closed into a parallel bundle: two on the bottom so it rests steadily when laid down. */
const LEG_ANGLES = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];

const BOWL = lathe([[0, 0], [0.03, 0.002], [0.038, 0.012], [0.04, 0.022], [0, 0.022]], 32);
const PAN_LOCK = knurl(0.012, 0.012, 12, 0.002);

/** One two-section leg hanging straight down from the apex. */
function Leg() {
  const len = APEX_Y;
  return (
    <group position={[APEX_R, APEX_Y, 0]}>
      <mesh position={[0, -UPPER / 2, 0]} material={MAT.body} castShadow>
        <cylinderGeometry args={[0.011, 0.011, UPPER, 16]} />
        <Ed />
      </mesh>
      <mesh position={[0, -0.03, 0]} material={MAT.rubber}>
        <cylinderGeometry args={[0.014, 0.014, 0.05, 16]} />
      </mesh>
      <mesh position={[0, -UPPER, 0]} material={MAT.rubber}>
        <cylinderGeometry args={[0.015, 0.013, 0.02, 16]} />
      </mesh>
      <mesh position={[0, -(UPPER + len) / 2, 0]} material={MAT.metal} castShadow>
        <cylinderGeometry args={[0.0075, 0.0075, len - UPPER, 12]} />
      </mesh>
      <mesh position={[0, -len + 0.006, 0]} material={MAT.rubber}>
        <sphereGeometry args={[0.011, 16, 8]} />
      </mesh>
    </group>
  );
}

/** Folded video tripod in upright local space: closed legs, fluid head with bowl, quick-release plate and pan bar laid along the legs. */
function Tripod() {
  return (
    <group>
      {LEG_ANGLES.map((a) => (
        <group key={a} rotation={[0, a, 0]}>
          <Leg />
        </group>
      ))}
      <mesh position={[0, APEX_Y, 0]} material={MAT.body} castShadow>
        <cylinderGeometry args={[0.042, 0.036, 0.026, 32]} />
        <Ed />
      </mesh>
      <mesh geometry={BOWL} position={[0, APEX_Y + 0.013, 0]} material={MAT.metal} />
      <mesh position={[0, APEX_Y + 0.05, 0]} material={MAT.body} castShadow>
        <cylinderGeometry args={[0.03, 0.033, 0.03, 32]} />
        <Ed />
      </mesh>
      <mesh geometry={PAN_LOCK} position={[0.035, APEX_Y + 0.045, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.metal} />
      <RoundedBox args={[0.064, 0.042, 0.06]} radius={0.012} smoothness={3} position={[0, APEX_Y + 0.085, 0]} material={MAT.body} castShadow>
        <Ed />
      </RoundedBox>
      <mesh position={[0.036, APEX_Y + 0.085, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.accent}>
        <cylinderGeometry args={[0.012, 0.012, 0.01, 20]} />
      </mesh>
      <mesh position={[0, APEX_Y + 0.11, 0]} material={MAT.metal}>
        <boxGeometry args={[0.05, 0.008, 0.09]} />
      </mesh>
      <group position={[0, APEX_Y + 0.06, 0.052]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh position={[0, 0, -0.08]} rotation={[Math.PI / 2, 0, 0]} material={MAT.metal}>
          <cylinderGeometry args={[0.006, 0.006, 0.16, 12]} />
        </mesh>
        <mesh position={[0, 0, -0.135]} rotation={[Math.PI / 2, 0, 0]} material={MAT.rubber}>
          <cylinderGeometry args={[0.01, 0.01, 0.055, 16]} />
        </mesh>
      </group>
    </group>
  );
}

/** Folded tripod lying on the shelf along local x, head at -x. Origin at bottom, on the slot centre (the bundle is slightly off-centre along x). */
export function TripodModel() {
  return (
    <group position={[TOTAL_H / 2, 0.05, 0]} rotation={[0, 0, Math.PI / 2]}>
      <Tripod />
    </group>
  );
}
