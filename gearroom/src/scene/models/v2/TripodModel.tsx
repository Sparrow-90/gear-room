import { RoundedBox } from '@react-three/drei';
import { Ed, knurl, lathe, MAT } from './parts';

/** Apex height (top casting) and foot spread radius of the standing tripod. */
const APEX_Y = 0.3;
const APEX_R = 0.03;
const SPREADER_Y = 0.11;
/** Total height of the standing tripod (apex + head + plate). */
const TOTAL_H = APEX_Y + 0.114;

function legGeometry(footR: number) {
  const tilt = Math.atan((footR - APEX_R) / APEX_Y);
  const len = Math.hypot(footR - APEX_R, APEX_Y);
  return { tilt, len, upper: len * 0.55, spreaderR: APEX_R + (APEX_Y - SPREADER_Y) * Math.tan(tilt) };
}
const SPREAD = legGeometry(0.15);
/** Folded: legs closed into a parallel bundle. */
const CLOSED = legGeometry(APEX_R);
const SPREAD_ANGLES = [Math.PI / 2, Math.PI / 2 + (2 * Math.PI) / 3, Math.PI / 2 + (4 * Math.PI) / 3];
/** Folded legs: two on the bottom so the bundle rests steadily when laid down. */
const CLOSED_ANGLES = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];

const BOWL = lathe([[0, 0], [0.03, 0.002], [0.038, 0.012], [0.04, 0.022], [0, 0.022]], 32);
const PAN_LOCK = knurl(0.012, 0.012, 12, 0.002);

/** One two-section leg hanging from the apex, tilted outward along local +x. */
function Leg({ g }: { g: ReturnType<typeof legGeometry> }) {
  const { tilt, len, upper } = g;
  return (
    <group position={[APEX_R, APEX_Y, 0]} rotation={[0, 0, tilt]}>
      <mesh position={[0, -upper / 2, 0]} material={MAT.body} castShadow>
        <cylinderGeometry args={[0.011, 0.011, upper, 16]} />
        <Ed />
      </mesh>
      <mesh position={[0, -0.03, 0]} material={MAT.rubber}>
        <cylinderGeometry args={[0.014, 0.014, 0.05, 16]} />
      </mesh>
      <mesh position={[0, -upper, 0]} material={MAT.rubber}>
        <cylinderGeometry args={[0.015, 0.013, 0.02, 16]} />
      </mesh>
      <mesh position={[0, -(upper + len) / 2, 0]} material={MAT.metal} castShadow>
        <cylinderGeometry args={[0.0075, 0.0075, len - upper, 12]} />
      </mesh>
      <mesh position={[0, -len + 0.006, 0]} material={MAT.rubber}>
        <sphereGeometry args={[0.011, 16, 8]} />
      </mesh>
    </group>
  );
}

/** Video tripod upright: legs (spread or closed), mid-level spreader when spread, fluid head with bowl, quick-release plate and pan bar. */
function Tripod({ folded }: { folded: boolean }) {
  const g = folded ? CLOSED : SPREAD;
  return (
    <group>
      {(folded ? CLOSED_ANGLES : SPREAD_ANGLES).map((a) => (
        <group key={a} rotation={[0, a, 0]}>
          <Leg g={g} />
          {!folded && (
            <mesh position={[g.spreaderR / 2, SPREADER_Y, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.metal}>
              <cylinderGeometry args={[0.004, 0.004, g.spreaderR, 8]} />
            </mesh>
          )}
        </group>
      ))}
      {!folded && (
        <mesh position={[0, SPREADER_Y, 0]} material={MAT.body}>
          <cylinderGeometry args={[0.014, 0.014, 0.014, 16]} />
        </mesh>
      )}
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
      <group
        position={folded ? [0, APEX_Y + 0.06, 0.052] : [-0.02, APEX_Y + 0.085, -0.03]}
        rotation={folded ? [-Math.PI / 2, 0, 0] : [-0.35, -0.5, 0]}
      >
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

/** Standing tripod with spread legs (alternative look, ~0.41 m tall). Origin at bottom centre. */
export function TripodStandingModel() {
  return <Tripod folded={false} />;
}

/** Folded tripod lying on the shelf along local x, head at -x. Origin at bottom centre. */
export function TripodModel() {
  return (
    <group position={[TOTAL_H / 2, 0.05, 0]} rotation={[0, 0, Math.PI / 2]}>
      <Tripod folded />
    </group>
  );
}
