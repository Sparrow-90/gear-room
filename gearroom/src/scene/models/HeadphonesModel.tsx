import { CatmullRomCurve3, LatheGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { Ed } from './outline';
import { lathe, MAT } from './parts';

/** Cup centres (x, z); the cups are swivelled flat, ear pads down. */
const CUP_X = 0.1;
const CUP_Z = 0.065;
const BAND_R = 0.1;

/** Half-ring lathe (around y) over the back (−z), from x = +r through z = −r to x = −r; `span` < 1 keeps only the middle part. */
function arc(profile: [number, number][], span = 1): LatheGeometry {
  const len = Math.PI * span;
  return new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 32, Math.PI - len / 2, len);
}

const BAND = arc([[0.097, 0.012], [0.104, 0.012], [0.104, 0.042], [0.097, 0.042], [0.097, 0.012]]);
const CUSHION = arc([[0.086, 0.017], [0.097, 0.015], [0.097, 0.039], [0.086, 0.037], [0.086, 0.017]], 0.5);
const SHELL = lathe([[0.044, 0], [0.046, 0.006], [0.046, 0.02], [0.042, 0.028], [0.032, 0.033], [0, 0.034]], 32);

/** Coiled cable lying flat in front of the cups: lead from the left cup, a stretched coil along x, straight run to the plug. */
const CABLE = (() => {
  const pts = [new Vector3(-0.128, 0.018, 0.094), new Vector3(-0.142, 0.006, 0.112), new Vector3(-0.128, 0.0125, 0.13)];
  const turns = 16;
  const pitch = 0.0125;
  const steps = 6;
  for (let i = 1; i <= turns * steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push(new Vector3(-0.128 + (i / steps) * pitch, 0.0125 + 0.01 * Math.cos(a), 0.13 + 0.01 * Math.sin(a)));
  }
  pts.push(new Vector3(0.085, 0.004, 0.13), new Vector3(0.1, 0.005, 0.13));
  return new TubeGeometry(new CatmullRomCurve3(pts), turns * steps * 2, 0.0025, 5);
})();

/** One ear cup lying on its pad: round pillow, closed shell, flat cap plate; the yoke forks around it to two pivots. */
function Cup({ side }: { side: -1 | 1 }) {
  return (
    <group position={[side * CUP_X, 0, CUP_Z]}>
      <mesh position={[0, 0.0105, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT.rubber} castShadow>
        <torusGeometry args={[0.035, 0.0105, 8, 32]} />
      </mesh>
      <mesh position={[0, 0.004, 0]} material={MAT.rubber}>
        <cylinderGeometry args={[0.03, 0.03, 0.008, 32]} />
      </mesh>
      <mesh geometry={SHELL} position={[0, 0.019, 0]} material={MAT.body} castShadow>
        <Ed />
      </mesh>
      <mesh position={[0, 0.0535, 0]} material={MAT.metal}>
        <cylinderGeometry args={[0.024, 0.024, 0.0015, 32]} />
      </mesh>
      {side === -1 && (
        <mesh position={[0, 0.0525, 0]} material={MAT.accent}>
          <cylinderGeometry args={[0.0265, 0.0265, 0.0015, 32]} />
        </mesh>
      )}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} material={MAT.metal}>
        <torusGeometry args={[0.05, 0.0035, 6, 24, Math.PI]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.048, 0.03, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.metal}>
          <cylinderGeometry args={[0.0055, 0.0055, 0.008, 12]} />
        </mesh>
      ))}
      <mesh position={[0, 0.03, -0.05 - 0.005]} material={MAT.metal}>
        <boxGeometry args={[0.012, 0.01, 0.012]} />
      </mesh>
    </group>
  );
}

/**
 * Closed-back studio headphones (MDR-7506-like) lying flat: headband on its edge with a padded middle, sliders, yokes,
 * cups swivelled flat on their pads, coiled cable with a plug in front. Origin at the bottom, on the slot centre (the
 * shape is not exactly symmetric; MODEL_BOUNDS holds the symmetric extent).
 */
export function HeadphonesModel() {
  return (
    <group>
      <mesh geometry={BAND} material={MAT.body} castShadow>
        <Ed />
      </mesh>
      <mesh geometry={CUSHION} material={MAT.rubber} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (BAND_R + 0.0005), 0.027, 0.003]} material={MAT.metal}>
          <boxGeometry args={[0.005, 0.014, 0.012]} />
        </mesh>
      ))}
      <Cup side={-1} />
      <Cup side={1} />
      <mesh geometry={CABLE} material={MAT.body} castShadow />
      <mesh position={[-0.128, 0.018, 0.094]} rotation={[0.9, 0, 0.6]} material={MAT.rubber}>
        <cylinderGeometry args={[0.0045, 0.0035, 0.016, 10]} />
      </mesh>
      <group position={[0.1, 0.005, 0.13]} rotation={[0, 0, -Math.PI / 2]}>
        <mesh position={[0, 0.013, 0]} material={MAT.rubber} castShadow>
          <cylinderGeometry args={[0.005, 0.0035, 0.026, 12]} />
          <Ed />
        </mesh>
        <mesh position={[0, 0.034, 0]} material={MAT.metal}>
          <cylinderGeometry args={[0.0045, 0.0045, 0.016, 12]} />
        </mesh>
        <mesh position={[0, 0.048, 0]} material={MAT.metal}>
          <cylinderGeometry args={[0.0032, 0.0032, 0.014, 12]} />
        </mesh>
      </group>
    </group>
  );
}
