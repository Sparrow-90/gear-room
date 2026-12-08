import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, Euler, type InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import type { FixtureType } from '../domain/types';
import { extrude } from './models/parts';
import { CASE, COLORS, FIXTURE_BOARD as T, PEGBOARD, slotLocalX, STAND_BOX } from './layout';

/** Colours of a fixture body: main panels, the recessed (back / foam) parts and dark metal hardware (hanger). */
export interface BodyColors { main: string; back: string; metal: string }

/** Open lid thickness of a case. */
const LID = 0.03;

function Board({ size, position, color }: { size: [number, number, number]; position: [number, number, number]; color: string }) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.8} />
    </mesh>
  );
}

/** Small accent strip on a front edge, the fixture's one orange detail. */
function AccentStrip({ x, y, z }: { x: number; y: number; z: number }) {
  return (
    <mesh position={[x, y, z]}>
      <boxGeometry args={[0.16, T, 0.004]} />
      <meshBasicMaterial color={COLORS.accent} />
    </mesh>
  );
}

/** Open shelving: side panels, a board under each level plus the top, thin back panel. */
function ShelfBody({ c }: { c: BodyColors }) {
  const { width: w, depth: d, height: h, levelHeights } = FIXTURE_TYPES.shelf;
  return (
    <>
      {[-1, 1].map((side) => (
        <Board key={side} size={[T, h, d]} position={[side * (w / 2 - T / 2), h / 2, 0]} color={c.main} />
      ))}
      {[...levelHeights, h].map((y) => (
        <Board key={y} size={[w - 2 * T, T, d]} position={[0, y - T / 2, 0]} color={c.main} />
      ))}
      <Board size={[w - 2 * T, h, 0.01]} position={[0, h / 2, -d / 2 + 0.005]} color={c.back} />
      <AccentStrip x={-w / 2 + 0.12} y={levelHeights[0] - T / 2} z={d / 2 + 0.002} />
    </>
  );
}

/** Tall cabinet without doors: side walls, top, back, a board per level and a recessed plinth below level 1. */
function CabinetBody({ c }: { c: BodyColors }) {
  const { width: w, depth: d, height: h, levelHeights } = FIXTURE_TYPES.cabinet;
  const plinth = levelHeights[0] - T;
  return (
    <>
      {[-1, 1].map((side) => (
        <Board key={side} size={[T, h, d]} position={[side * (w / 2 - T / 2), h / 2, 0]} color={c.main} />
      ))}
      <Board size={[w, T, d]} position={[0, h - T / 2, 0]} color={c.main} />
      {levelHeights.map((y) => (
        <Board key={y} size={[w - 2 * T, T, d]} position={[0, y - T / 2, 0]} color={c.main} />
      ))}
      <Board size={[w - 2 * T, h - T, 0.01]} position={[0, (h - T) / 2, -d / 2 + 0.005]} color={c.back} />
      <Board size={[w - 2 * T, plinth, 0.02]} position={[0, plinth / 2, d / 2 - 0.04]} color={c.back} />
      <AccentStrip x={-w / 2 + 0.12} y={h - T / 2} z={d / 2 + 0.002} />
    </>
  );
}

/** Work table: top slab whose surface is the single level, four square legs. */
function TableBody({ c }: { c: BodyColors }) {
  const { width: w, depth: d, height: h } = FIXTURE_TYPES.table;
  const top = 0.04;
  const leg = 0.05;
  const legH = h - top;
  return (
    <>
      <Board size={[w, top, d]} position={[0, h - top / 2, 0]} color={c.main} />
      {[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => (
        <Board
          key={`${sx}:${sz}`}
          size={[leg, legH, leg]}
          position={[sx * (w / 2 - leg), legH / 2, sz * (d / 2 - leg)]}
          color={c.back}
        />
      ))}
      <AccentStrip x={-w / 2 + 0.12} y={h - top / 2} z={d / 2 + 0.002} />
    </>
  );
}

/**
 * Transport case on the floor: a hard shell open at the top, foam inside up to just below the rim with a pocket per slot
 * (the gear stands on the pocket floor, so it sits IN the case), lid open upright on the back edge.
 */
function CaseBody({ c }: { c: BodyColors }) {
  const { width: w, depth: d, height: h, slotsPerLevel: n } = FIXTURE_TYPES.case;
  const { wall, floor, foamTop, pocket: [pw, pd] } = CASE;
  const iw = w - 2 * wall;
  const id = d - 2 * wall;
  const foamH = foamTop - floor;
  const foamY = (foamTop + floor) / 2;
  const rim = (id - pd) / 2;
  const pocketX = Array.from({ length: n }, (_, i) => slotLocalX({ type: 'case' }, i + 1));
  // Foam strips between and beside the pockets, along x: from the inner side wall to the first pocket, between pockets, to the other wall.
  const edges = [-iw / 2, ...pocketX.flatMap((x) => [x - pw / 2, x + pw / 2]), iw / 2];
  const columns = Array.from({ length: n + 1 }, (_, i) => [edges[2 * i], edges[2 * i + 1]] as const).filter(([a, b]) => b - a > 0.001);
  return (
    <>
      <Board size={[w, wall, d]} position={[0, wall / 2, 0]} color={c.main} />
      {[-1, 1].map((side) => (
        <Board key={`x${side}`} size={[wall, h - wall, d]} position={[side * (w / 2 - wall / 2), (h + wall) / 2, 0]} color={c.main} />
      ))}
      {[-1, 1].map((side) => (
        <Board key={`z${side}`} size={[iw, h - wall, wall]} position={[0, (h + wall) / 2, side * (d / 2 - wall / 2)]} color={c.main} />
      ))}
      <Board size={[iw, floor - wall, id]} position={[0, (floor + wall) / 2, 0]} color={c.back} />
      {[-1, 1].map((side) => (
        <Board key={`rim${side}`} size={[iw, foamH, rim]} position={[0, foamY, side * (id / 2 - rim / 2)]} color={c.back} />
      ))}
      {columns.map(([a, b]) => (
        <Board key={a} size={[b - a, foamH, pd]} position={[(a + b) / 2, foamY, 0]} color={c.back} />
      ))}
      <Board size={[w, d, LID]} position={[0, h + d / 2, -d / 2 + LID / 2]} color={c.main} />
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (w / 2 - 0.16), h - 0.05, d / 2 + 0.008]}>
          <boxGeometry args={[0.08, 0.05, 0.016]} />
          {side < 0
            ? <meshBasicMaterial color={COLORS.accent} />
            : <meshStandardMaterial color={COLORS.gearSoft} roughness={0.8} />}
        </mesh>
      ))}
    </>
  );
}

/** Hanger bar: flat steel plate, thickness and extent across (local z; the wall is at -depth/2, the hooks at z = 0). */
const BAR_T = 0.008;
const BAR_BACK = -0.05;
const BAR_FRONT = 0.06;
/** Notch: half width and how far behind the hook line (z = 0) it reaches. */
const NOTCH_HW = 0.012;
const NOTCH_BACK = -0.012;
/** L-brackets: x positions (between hooks 1–2 and 5–6), arm height, wall plate size. */
const BRACKET_X = [-0.5, 0.5];
const ARM_H = 0.035;
const PLATE: [number, number, number] = [0.04, 0.24, 0.008];

/** Outline of the bar seen from above (x, z), with a notch open to the front at every hook. */
function barOutline(): [number, number][] {
  const { width: w, slotsPerLevel: n } = FIXTURE_TYPES.hanger;
  const pts: [number, number][] = [[-w / 2, BAR_BACK], [w / 2, BAR_BACK], [w / 2, BAR_FRONT]];
  for (let i = n; i >= 1; i--) {
    const x = slotLocalX({ type: 'hanger' }, i);
    pts.push([x + NOTCH_HW, BAR_FRONT], [x + NOTCH_HW, NOTCH_BACK], [x - NOTCH_HW, NOTCH_BACK], [x - NOTCH_HW, BAR_FRONT]);
  }
  pts.push([-w / 2, BAR_FRONT]);
  return pts;
}

/** Built once: extruded along +z then laid flat (+π/2 about x maps the outline's y to world +z). */
const BAR = extrude(barOutline(), BAR_T, 0);

function Metal({ size, position, color }: { size: [number, number, number]; position: [number, number, number]; color: string }) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.5} metalness={0.3} />
    </mesh>
  );
}

/**
 * Wall rack for light stands (after the Manfrotto-style rack): a flat notched bar on two L-brackets screwed to the
 * wall behind (local -z). The top of the bar is the hook level; stands hang in the notches at z = 0.
 */
function HangerBody({ c }: { c: BodyColors }) {
  const { width: w, depth: d, levelHeights } = FIXTURE_TYPES.hanger;
  const top = levelHeights[0];
  const wall = -d / 2;
  const armLen = BAR_FRONT - 0.01 - wall;
  return (
    <>
      <mesh geometry={BAR} position={[0, top - BAR_T / 2, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={c.metal} roughness={0.5} metalness={0.3} />
      </mesh>
      {BRACKET_X.map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <Metal size={[0.008, ARM_H, armLen]} position={[0, top - BAR_T - ARM_H / 2, wall + armLen / 2]} color={c.metal} />
          <Metal size={PLATE} position={[0, top - BAR_T - PLATE[1] / 2, wall + PLATE[2] / 2]} color={c.metal} />
          {[0.04, PLATE[1] - 0.04].map((dy) => (
            <mesh key={dy} position={[0, top - BAR_T - dy, wall + PLATE[2] + 0.002]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.007, 0.007, 0.004, 12]} />
              <meshStandardMaterial color={COLORS.gearMetal} roughness={0.4} metalness={0.5} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[-w / 2 + 0.06, top - BAR_T / 2, BAR_FRONT + 0.0015]}>
        <boxGeometry args={[0.08, BAR_T, 0.003]} />
        <meshBasicMaterial color={COLORS.accent} />
      </mesh>
    </>
  );
}

/** Pegboard hole grid: columns on the peg x values (pitch 0.075 m), rows 0.05 m apart, every other row shifted half a column. */
const HOLE_PITCH_X = 0.075;
const HOLE_PITCH_Y = 0.05;
const HOLE: [number, number] = [0.011, 0.026];
const HOLES = (() => {
  const pts: [number, number][] = [];
  const margin = 0.04;
  const cols = Math.floor((FIXTURE_TYPES.pegboard.width / 2 - margin) / HOLE_PITCH_X);
  for (let row = 0, y = PEGBOARD.bottom + margin; y <= PEGBOARD.top - margin; row++, y += HOLE_PITCH_Y) {
    // Even rows: x = k·pitch (through the pegs); odd rows: halfway between.
    const shift = row % 2 === 0 ? 0 : 0.5;
    for (let k = -cols; k + shift <= cols; k++) pts.push([(k + shift) * HOLE_PITCH_X, y]);
  }
  return pts;
})();

/** Oval hole: a flat disc stretched vertically, standing proud of the board face by a hair. */
function PegHoles({ color }: { color: string }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    const q = new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, 0));
    const scale = new Vector3(HOLE[0], 1, HOLE[1]);
    HOLES.forEach(([x, y], i) => {
      mesh.setMatrixAt(i, m.compose(new Vector3(x, y, PEGBOARD.boardFront + 0.0006), q, scale));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, HOLES.length]} raycast={() => null}>
      <cylinderGeometry args={[0.5, 0.5, 0.001, 12]} />
      <meshBasicMaterial color={color} />
    </instancedMesh>
  );
}

/** One peg: a short collar on the board, a rod out to the hang line, an upturned tip in front. Origin at the hang point. */
function Peg({ color }: { color: string }) {
  const { pegR: r, pegTipZ: tip, boardFront: back } = PEGBOARD;
  const len = tip - back;
  return (
    <group>
      <mesh position={[0, -r, back + len / 2]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[r, r, len, 10]} />
        <meshStandardMaterial color={color} roughness={0.5} metalness={0.3} />
      </mesh>
      <mesh position={[0, -r + 0.011, tip]} castShadow>
        <cylinderGeometry args={[r, r, 0.022 + r, 10]} />
        <meshStandardMaterial color={color} roughness={0.5} metalness={0.3} />
      </mesh>
      <mesh position={[0, -r + 0.004, back + 0.006]}>
        <boxGeometry args={[0.016, 0.03, 0.012]} />
        <meshStandardMaterial color={color} roughness={0.5} metalness={0.3} />
      </mesh>
    </group>
  );
}

/**
 * Pegboard (SKÅDIS-like): a light board with a staggered grid of oval holes, stood off the wall (local -z) on two
 * battens, and 8 hook-shaped pegs at the slot positions. The top of each peg is the slot's hang point (z = 0).
 */
function PegboardBody({ c }: { c: BodyColors }) {
  const { width: w, depth: d, levels, slotsPerLevel: n, levelHeights } = FIXTURE_TYPES.pegboard;
  const { batten, thickness, bottom, top } = PEGBOARD;
  const wall = -d / 2;
  const holeColor = useMemo(() => `#${new Color(c.back).lerp(new Color(c.metal), 0.45).getHexString()}`, [c.back, c.metal]);
  return (
    <>
      <Board size={[w, top - bottom, thickness]} position={[0, (top + bottom) / 2, wall + batten + thickness / 2]} color={c.main} />
      <PegHoles color={holeColor} />
      {[bottom + 0.06, top - 0.06].map((y) => (
        <Board key={y} size={[w - 0.08, 0.05, batten]} position={[0, y, wall + batten / 2]} color={c.back} />
      ))}
      {Array.from({ length: levels }, (_, l) => Array.from({ length: n }, (_, i) => (
        <group key={`${l}:${i}`} position={[slotLocalX({ type: 'pegboard' }, i + 1), levelHeights[l], 0]}>
          <Peg color={c.metal} />
        </group>
      )))}
      <mesh position={[-w / 2 + 0.06, bottom + 0.015, PEGBOARD.boardFront + 0.001]}>
        <boxGeometry args={[0.08, 0.008, 0.002]} />
        <meshBasicMaterial color={COLORS.accent} />
      </mesh>
    </>
  );
}

/** Top edge of the stand box's side walls and dividers: a straight slope from the low front wall up to the back wall. */
function boxSlope(z: number): number {
  const { depth: d } = FIXTURE_TYPES.stand_box;
  const { frontH, backH } = STAND_BOX;
  return frontH + ((d / 2 - z) / d) * (backH - frontH);
}

/**
 * Side panel or divider profile seen from the side, extruded across x. Shape x is -z (it is turned +π/2 about y), y up:
 * from `bottom` at the front (z = zFront) and back (z = -zFront), up to the slope.
 */
function slopedPanel(zFront: number, bottom: number, thickness: number) {
  return extrude([[-zFront, bottom], [zFront, bottom], [zFront, boxSlope(-zFront)], [-zFront, boxSlope(zFront)]], thickness, 0);
}

const BOX_SIDE = slopedPanel(FIXTURE_TYPES.stand_box.depth / 2, STAND_BOX.base, STAND_BOX.wall);
const BOX_DIVIDER = slopedPanel(FIXTURE_TYPES.stand_box.depth / 2 - STAND_BOX.wall, STAND_BOX.floor, STAND_BOX.divider);

/** Swivel caster under a corner: top plate, fork, rubber wheel touching the floor (y = 0). */
function Caster({ color }: { color: string }) {
  const r = 0.019;
  return (
    <group>
      <Metal size={[0.05, 0.005, 0.05]} position={[0, STAND_BOX.base - 0.0025, 0]} color={color} />
      <Metal size={[0.028, STAND_BOX.base - 0.005 - r, 0.02]} position={[0, (STAND_BOX.base - 0.005 + r) / 2, -0.008]} color={color} />
      <mesh position={[0, r, -0.008]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[r, r, 0.016, 16]} />
        <meshStandardMaterial color={COLORS.gearSoft} roughness={0.9} />
      </mesh>
    </group>
  );
}

/**
 * Mobile box for stands (after the user's photo): a white carcass on four casters, a low front wall and a tall back
 * wall with sloped sides between them, a row divider and three dividers per row making 2 × 4 compartments. Front = +z;
 * the compartment floors are at STAND_BOX.floor (the level heights).
 */
function StandBoxBody({ c }: { c: BodyColors }) {
  const { width: w, depth: d, slotsPerLevel: n } = FIXTURE_TYPES.stand_box;
  const { wall, divider, base, floor, frontH, backH } = STAND_BOX;
  const inner = w - 2 * wall;
  const rowH = boxSlope(0);
  return (
    <>
      {[-1, 1].map((side) => (
        <mesh key={side} geometry={BOX_SIDE} position={[side * (w / 2 - wall / 2), 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={c.main} roughness={0.8} />
        </mesh>
      ))}
      <Board size={[inner, frontH - base, wall]} position={[0, (frontH + base) / 2, d / 2 - wall / 2]} color={c.main} />
      <Board size={[inner, backH - base, wall]} position={[0, (backH + base) / 2, -d / 2 + wall / 2]} color={c.main} />
      <Board size={[inner, floor - base, d - 2 * wall]} position={[0, (floor + base) / 2, 0]} color={c.back} />
      <Board size={[inner, rowH - floor, divider]} position={[0, (rowH + floor) / 2, 0]} color={c.back} />
      {Array.from({ length: n - 1 }, (_, i) => {
        const x = (slotLocalX({ type: 'stand_box' }, i + 1) + slotLocalX({ type: 'stand_box' }, i + 2)) / 2;
        return (
          <mesh key={x} geometry={BOX_DIVIDER} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow>
            <meshStandardMaterial color={c.back} roughness={0.8} />
          </mesh>
        );
      })}
      {[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => (
        <group key={`${sx}:${sz}`} position={[sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06)]}>
          <Caster color={c.metal} />
        </group>
      ))}
      <AccentStrip x={-w / 2 + 0.12} y={frontH - 0.04} z={d / 2 + 0.002} />
    </>
  );
}

const BODIES = { shelf: ShelfBody, cabinet: CabinetBody, table: TableBody, case: CaseBody, hanger: HangerBody, pegboard: PegboardBody, stand_box: StandBoxBody } satisfies Record<FixtureType, unknown>;

/** Body of a fixture of the given type, in its local frame (origin at the floor centre of the footprint). */
export function FixtureBody({ type, colors }: { type: FixtureType; colors: BodyColors }) {
  const Body = BODIES[type];
  return <Body c={colors} />;
}
