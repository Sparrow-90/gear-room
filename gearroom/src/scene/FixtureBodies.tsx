import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import type { FixtureType } from '../domain/types';
import { extrude } from './models/parts';
import { COLORS, FIXTURE_BOARD as T, slotLocalX } from './layout';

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

/** Transport case on the floor: shell up to the level height with a foam top, lid open upright on the back edge. */
function CaseBody({ c }: { c: BodyColors }) {
  const { width: w, depth: d, height: h } = FIXTURE_TYPES.case;
  return (
    <>
      <Board size={[w, h, d]} position={[0, h / 2, 0]} color={c.main} />
      <mesh position={[0, h + 0.001, LID / 2]} receiveShadow>
        <boxGeometry args={[w - 0.06, 0.002, d - LID - 0.06]} />
        <meshStandardMaterial color={c.back} roughness={0.95} />
      </mesh>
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

/** Placeholder pegboard (real model in Task 2): a flat panel against the wall. */
function PegboardBody({ c }: { c: BodyColors }) {
  const { width: w, depth: d, levelHeights } = FIXTURE_TYPES.pegboard;
  const h = levelHeights[1] - levelHeights[0] + 0.5;
  return (
    <mesh position={[0, levelHeights[1] - h / 2 + 0.1, -d / 2 + 0.01]} castShadow receiveShadow>
      <boxGeometry args={[w, h, 0.02]} />
      <meshStandardMaterial color={c.main} roughness={0.8} />
    </mesh>
  );
}

const BODIES = { shelf: ShelfBody, cabinet: CabinetBody, table: TableBody, case: CaseBody, hanger: HangerBody, pegboard: PegboardBody } satisfies Record<FixtureType, unknown>;

/** Body of a fixture of the given type, in its local frame (origin at the floor centre of the footprint). */
export function FixtureBody({ type, colors }: { type: FixtureType; colors: BodyColors }) {
  const Body = BODIES[type];
  return <Body c={colors} />;
}
