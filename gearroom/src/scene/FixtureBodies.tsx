import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import type { FixtureType } from '../domain/types';
import { COLORS, FIXTURE_BOARD as T } from './layout';

/** Colours of a fixture body: main panels and the recessed (back / foam) parts. */
export interface BodyColors { main: string; back: string }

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

const BODIES = { shelf: ShelfBody, cabinet: CabinetBody, table: TableBody, case: CaseBody } satisfies Record<FixtureType, unknown>;

/** Body of a fixture of the given type, in its local frame (origin at the floor centre of the footprint). */
export function FixtureBody({ type, colors }: { type: FixtureType; colors: BodyColors }) {
  const Body = BODIES[type];
  return <Body c={colors} />;
}
