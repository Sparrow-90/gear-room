import { Ed } from './outline';
import { knurl, lathe, MAT } from './parts';

/** Riser sections, top to bottom: [radius, top y, bottom y]. The stand hangs from y = 0 (bar top) down to about -1 m. */
const TUBES: [number, number, number][] = [
  [0.011, -0.045, -0.31],
  [0.015, -0.31, -0.59],
  [0.019, -0.59, -0.965],
];
/** Height of the leg casting (hinge hub) and of the sliding collar that holds the leg braces. */
const HUB_Y = -0.625;
const SLIDER_Y = -0.885;
/** Legs: top at the hub, folded down along the base tube, slightly splayed; one leg faces +z. Tilt is about x, top end inwards. */
const LEG_TOP: [number, number] = [0.032, HUB_Y - 0.02];
const LEG_FOOT: [number, number] = [0.042, -0.975];
const LEG_ANGLES = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
const LEG_LEN = Math.hypot(LEG_FOOT[0] - LEG_TOP[0], LEG_FOOT[1] - LEG_TOP[1]);
const LEG_TILT = Math.atan2(LEG_FOOT[0] - LEG_TOP[0], LEG_TOP[1] - LEG_FOOT[1]);
/** Rubber foot at the end of each leg: centre height and size [w, h, d] (tilted with the leg). */
const FOOT_Y = LEG_FOOT[1] + 0.004;
const FOOT: [number, number, number] = [0.02, 0.03, 0.016];
/** Lowest point of the hanging stand (the tilted feet), below the suspension point: about 0.986 m. */
const DROP = -FOOT_Y + (FOOT[1] / 2) * Math.cos(LEG_TILT) + (FOOT[2] / 2) * Math.sin(LEG_TILT);

/** Spigot: stud with a narrower 3/8" tip, rising 0.02 m above the bar it hangs on (inside the outline margin). */
const SPIGOT = lathe([[0, -0.045], [0.009, -0.045], [0.009, -0.006], [0.008, -0.004], [0.008, 0.004], [0.0055, 0.006], [0.0055, 0.018], [0.004, 0.02], [0, 0.02]], 16);
const HUB = lathe([[0, -0.03], [0.026, -0.03], [0.034, -0.022], [0.034, 0.012], [0.024, 0.026], [0, 0.026]], 20);
const KNOB_HEAD = knurl(0.013, 0.012, 10, 0.002);

/** Locking knob on a collar: stem from the collar surface, knurled head; points along local +z of its group. */
function Knob({ y, r, angle }: { y: number; r: number; angle: number }) {
  return (
    <group position={[0, y, 0]} rotation={[0, angle, 0]}>
      <mesh position={[0, 0, r + 0.012]} rotation={[Math.PI / 2, 0, 0]} material={MAT.metal}>
        <cylinderGeometry args={[0.004, 0.004, 0.024, 8]} />
      </mesh>
      <mesh geometry={KNOB_HEAD} position={[0, 0, r + 0.03]} rotation={[Math.PI / 2, 0, 0]} material={MAT.body} castShadow>
        <Ed />
      </mesh>
    </group>
  );
}

/** One folded leg: square-ish tube from the hub to a rubber foot, plus its brace up from the sliding collar. */
function Leg({ angle }: { angle: number }) {
  const midY = (LEG_TOP[1] + LEG_FOOT[1]) / 2;
  const midR = (LEG_TOP[0] + LEG_FOOT[0]) / 2;
  // Brace: from the sliding collar to the leg, about 0.1 m above the foot.
  const braceFrom: [number, number] = [0.024, SLIDER_Y];
  const braceTo: [number, number] = [LEG_TOP[0] + (LEG_FOOT[0] - LEG_TOP[0]) * 0.55, LEG_TOP[1] + (LEG_FOOT[1] - LEG_TOP[1]) * 0.55];
  const braceLen = Math.hypot(braceTo[0] - braceFrom[0], braceTo[1] - braceFrom[1]);
  const braceTilt = Math.atan2(braceTo[0] - braceFrom[0], braceTo[1] - braceFrom[1]);
  return (
    <group rotation={[0, angle, 0]}>
      <mesh position={[0, midY, midR]} rotation={[-LEG_TILT, 0, 0]} material={MAT.metal} castShadow>
        <boxGeometry args={[0.016, LEG_LEN, 0.012]} />
        <Ed />
      </mesh>
      <mesh position={[0, FOOT_Y, LEG_FOOT[0]]} rotation={[-LEG_TILT, 0, 0]} material={MAT.rubber}>
        <boxGeometry args={[0.02, FOOT[1], FOOT[2]]} />
      </mesh>
      <mesh
        position={[0, (braceFrom[1] + braceTo[1]) / 2, (braceFrom[0] + braceTo[0]) / 2]}
        rotation={[braceTilt, 0, 0]}
        material={MAT.metal}
      >
        <boxGeometry args={[0.008, braceLen, 0.004]} />
      </mesh>
    </group>
  );
}

/**
 * Folded light stand hanging by its spigot: spigot, three telescoping riser sections with two locking collars and
 * knobs, leg casting, sliding brace collar and three legs folded down. Hanging model: origin at the suspension point
 * (the top of the bar the spigot rests on), the stand extends down along -y (MODEL_BOUNDS.light_stand holds the drop).
 */
export function LightStandModel() {
  return (
    <group>
      <mesh geometry={SPIGOT} material={MAT.metal} castShadow />
      {TUBES.map(([r, top, bottom]) => (
        <mesh key={r} position={[0, (top + bottom) / 2, 0]} material={MAT.metal} castShadow>
          <cylinderGeometry args={[r, r, top - bottom, 16]} />
          <Ed />
        </mesh>
      ))}
      <mesh position={[0, -0.05, 0]} material={MAT.body}>
        <cylinderGeometry args={[0.015, 0.015, 0.014, 16]} />
      </mesh>
      {/* Locking collars at the top of the two lower sections, each with a knob. */}
      <mesh position={[0, -0.325, 0]} material={MAT.body} castShadow>
        <cylinderGeometry args={[0.02, 0.022, 0.04, 16]} />
        <Ed />
      </mesh>
      <Knob y={-0.325} r={0.021} angle={0} />
      <mesh position={[0, -0.605, 0]} material={MAT.body} castShadow>
        <cylinderGeometry args={[0.024, 0.026, 0.045, 16]} />
        <Ed />
      </mesh>
      <Knob y={-0.605} r={0.025} angle={Math.PI / 2} />
      <mesh geometry={HUB} position={[0, HUB_Y, 0]} material={MAT.body} castShadow>
        <Ed />
      </mesh>
      <mesh position={[0, HUB_Y + 0.018, 0]} material={MAT.accent}>
        <cylinderGeometry args={[0.0345, 0.0345, 0.006, 20]} />
      </mesh>
      <mesh position={[0, SLIDER_Y, 0]} material={MAT.body} castShadow>
        <cylinderGeometry args={[0.026, 0.026, 0.03, 16]} />
        <Ed />
      </mesh>
      <mesh position={[0, -0.967, 0]} material={MAT.rubber}>
        <cylinderGeometry args={[0.021, 0.019, 0.012, 16]} />
      </mesh>
      {LEG_ANGLES.map((a) => <Leg key={a} angle={a} />)}
    </group>
  );
}

/**
 * The same folded stand standing in the box: legs down on the compartment floor, spigot up. Origin at the floor (the
 * feet), the stand grows up about 1 m (STAND_BOUNDS.light_stand).
 */
export function LightStandStandingModel() {
  return (
    <group position={[0, DROP, 0]}>
      <LightStandModel />
    </group>
  );
}
