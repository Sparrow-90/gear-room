import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three';
import { Ed } from './outline';
import { MAT } from './parts';

/** Cable radius (an XLR lead, about 6 mm thick). */
const R = 0.0032;

/**
 * XLR plug along its local +y, cable entry at the origin: strain relief, dark barrel, metal shell; the female end has a
 * flat face with an accent latch, the male end a longer shell around the pins.
 */
function XlrPlug({ male = false }: { male?: boolean }) {
  return (
    <>
      <mesh position={[0, 0.009, 0]} material={MAT.rubber}>
        <cylinderGeometry args={[0.0075, 0.0045, 0.018, 12]} />
      </mesh>
      <mesh position={[0, 0.034, 0]} material={MAT.body} castShadow>
        <cylinderGeometry args={[0.0095, 0.0085, 0.034, 16]} />
        <Ed />
      </mesh>
      <mesh position={[0, male ? 0.062 : 0.058, 0]} material={MAT.metal} castShadow>
        <cylinderGeometry args={[0.0098, 0.0098, male ? 0.022 : 0.014, 16]} />
      </mesh>
      {male ? (
        <mesh position={[0, 0.0735, 0]} material={MAT.rubber}>
          <cylinderGeometry args={[0.0075, 0.0075, 0.0015, 16]} />
        </mesh>
      ) : (
        <mesh position={[0.0085, 0.05, 0]} material={MAT.accent}>
          <boxGeometry args={[0.003, 0.008, 0.005]} />
        </mesh>
      )}
    </>
  );
}

/** Lying coil: loops of slightly different radius stacked flat, each a little turned. Centre (x, z) and loop data. */
const LOOPS: { r: number; y: number; turn: number }[] = [
  { r: 0.072, y: R, turn: 0 },
  { r: 0.069, y: 3 * R, turn: 0.5 },
  { r: 0.066, y: 5 * R, turn: 1.1 },
  { r: 0.07, y: 7 * R, turn: 1.7 },
];

/** Ends leaving the coil and running straight out to the plugs, lying on the shelf. */
const LYING_ENDS = [
  new TubeGeometry(new CatmullRomCurve3([
    new Vector3(0.058, R, 0.04), new Vector3(0.042, R, 0.075), new Vector3(0.047, R, 0.088),
  ]), 12, R, 6),
  new TubeGeometry(new CatmullRomCurve3([
    new Vector3(-0.06, 7 * R, 0.036), new Vector3(-0.05, 3 * R, 0.08), new Vector3(-0.042, R, 0.097),
  ]), 12, R, 6),
];

/**
 * XLR cable coiled into a flat loop, both plugs lying in front of it pointing apart (female right, male left).
 * Origin at the bottom, on the slot centre (the shape is not exactly symmetric; MODEL_BOUNDS holds the symmetric extent).
 */
export function CableModel() {
  return (
    <group>
      {LOOPS.map(({ r, y, turn }, i) => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, turn]} material={MAT.body} castShadow>
          <torusGeometry args={[r, R, 8, 48]} />
          {i === LOOPS.length - 1 && <Ed />}
        </mesh>
      ))}
      {LYING_ENDS.map((g, i) => <mesh key={i} geometry={g} material={MAT.body} castShadow />)}
      <group position={[0.047, 0.0095, 0.088]} rotation={[0, 0, -Math.PI / 2]}>
        <XlrPlug />
      </group>
      <group position={[-0.042, 0.0095, 0.097]} rotation={[0, 0, Math.PI / 2]}>
        <XlrPlug male />
      </group>
    </group>
  );
}

/**
 * One loop of the hanging coil in the x–y plane: pinched at the top where it lies on the peg, widest low down.
 * `w` half width, `h` drop of the loop's bottom, `z` offset across the peg, `lean` sideways sway of the bottom.
 */
function hangingLoop(w: number, h: number, z: number, lean: number): TubeGeometry {
  const pts: Vector3[] = [];
  const n = 40;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const u = (1 - Math.cos(t)) / 2; // 0 at the top, 1 at the bottom
    // Narrow neck under the strap, full width from about half way down.
    const spread = 0.2 + 0.8 * Math.min(1, Math.max(0, (u - 0.12) / 0.35));
    const x = w * Math.sin(t) * spread + lean * u;
    pts.push(new Vector3(x, R - h * u, z));
  }
  return new TubeGeometry(new CatmullRomCurve3(pts, true), 64, R, 6, true);
}

const HANG_LOOPS = [
  hangingLoop(0.088, 0.215, -0.009, -0.006),
  hangingLoop(0.092, 0.225, -0.003, 0.004),
  hangingLoop(0.085, 0.205, 0.003, -0.002),
  hangingLoop(0.09, 0.22, 0.009, 0.007),
];

/** Bottom of the plugs below the peg, and the two ends leaving the coil low down and hanging free. */
const PLUG_TOP = -0.27;
const HANG_ENDS = [
  new TubeGeometry(new CatmullRomCurve3([
    new Vector3(-0.07, -0.16, 0.009), new Vector3(-0.058, -0.21, 0.012), new Vector3(-0.045, -0.245, 0.012),
    new Vector3(-0.042, PLUG_TOP, 0.012),
  ]), 16, R, 6),
  new TubeGeometry(new CatmullRomCurve3([
    new Vector3(0.075, -0.17, -0.009), new Vector3(0.06, -0.215, -0.012), new Vector3(0.05, -0.24, -0.012),
    new Vector3(0.048, PLUG_TOP + 0.012, -0.012),
  ]), 16, R, 6),
];

/**
 * The same XLR cable coiled and hung over a peg: the loops lie on the peg at the top and hang down as a bundle, held
 * by an accent strap; both ends leave the coil low down and the plugs dangle below it. Hanging model: origin at the top
 * of the peg, the cable extends down (HANGING_BOUNDS.peg.cable).
 */
export function CableHangingModel() {
  return (
    <group>
      {HANG_LOOPS.map((g, i) => (
        <mesh key={i} geometry={g} material={MAT.body} castShadow>
          {i === 0 && <Ed />}
        </mesh>
      ))}
      {/* Hook-and-loop strap gathering the coil just below the peg. */}
      <mesh position={[0, -0.03, 0]} material={MAT.accent}>
        <boxGeometry args={[0.04, 0.014, 0.03]} />
      </mesh>
      {HANG_ENDS.map((g, i) => <mesh key={i} geometry={g} material={MAT.body} castShadow />)}
      <group position={[-0.042, PLUG_TOP, 0.012]} rotation={[Math.PI, 0, 0]}>
        <XlrPlug />
      </group>
      <group position={[0.048, PLUG_TOP + 0.012, -0.012]} rotation={[Math.PI, 0, 0]}>
        <XlrPlug male />
      </group>
    </group>
  );
}
