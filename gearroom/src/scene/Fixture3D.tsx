import { Text, useCursor } from '@react-three/drei';
import type { ThreeElements } from '@react-three/fiber';
import { Suspense, useMemo, useState } from 'react';
import { Color } from 'three';
import { configureTextBuilder } from 'troika-three-text';
import monoLatin from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff';
import monoLatinExt from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-ext-700-normal.woff';
import type { Fixture, FixtureType } from '../domain/types';
import { useGearStore } from '../store/useGearStore';
import { FixtureBody } from './FixtureBodies';
import { Highlight } from './Highlight';
import { LABEL_CHARACTERS } from './labelCharacters';
import { COLORS, degToRad, fixtureBounds } from './layout';
import { labelFlipped } from './viewQuarter';

// Local fonts only: troika tries the user font first, then the "default" one, and would otherwise
// fetch fallbacks from a CDN. Latin covers A-Z, latin-ext covers Polish letters such as "Ł".
configureTextBuilder({ defaultFontURL: monoLatinExt });

type GroupProps = ThreeElements['group'];
/** Pointer handlers forwarded to the fixture's root group (the build layer uses down/move/up for dragging). */
export type FixtureHandlers = Pick<GroupProps, 'onClick' | 'onPointerDown' | 'onPointerMove' | 'onPointerUp'>;

/**
 * Extra lift of a fixture's label above its height. A wall-mounted fixture's label stands on the front edge of the
 * footprint while the bar (hanger) or board (pegboard) lies further back, so in the isometric view the fixture would
 * otherwise run across the text. The box's label sits above its back wall, clear of the stands reaching above it.
 */
const LABEL_LIFT: Partial<Record<FixtureType, number>> = { hanger: 0.12, pegboard: 0.16, stand_box: 0.26 };
/** Fixtures whose label sits on the back edge of the footprint (above the back wall) instead of the front edge. */
const LABEL_AT_BACK: ReadonlySet<FixtureType> = new Set(['stand_box']);

/** Share of the tint mixed into each base colour: strong enough to read as red, light enough to keep the two-tone shading. */
const TINT_MIX = 0.6;
const blend = (base: string, tint: string) => `#${new Color(base).lerp(new Color(tint), TINT_MIX).getHexString()}`;

/**
 * A fixture of any type, placed and rotated in the room, with its label above it.
 * Draws only the bare fixture: assets on its slots are rendered by the caller.
 * `tint` is blended into the body colours (e.g. a layout issue); `selected` draws the accent outline.
 */
export function Fixture3D({ fixture, selected = false, tint, ...handlers }: {
  fixture: Fixture;
  selected?: boolean;
  tint?: string;
} & FixtureHandlers) {
  const [hovered, setHovered] = useState(false);
  const interactive = Object.values(handlers).some(Boolean);
  useCursor(interactive && hovered);
  const [w, h, d] = fixtureBounds(fixture.type);
  // Seen from behind (the view turned so the fixture faces away), the label is turned half a turn and moved to the
  // opposite edge: it reads left to right from the camera instead of mirrored.
  const flip = useGearStore((s) => labelFlipped(fixture.rotation, s.shownQuarter));
  const labelZ = LABEL_AT_BACK.has(fixture.type) ? -d / 2 + 0.03 : d / 2;
  const colors = useMemo(
    () => (tint
      ? { main: blend(COLORS.shelf, tint), back: blend(COLORS.shelfBack, tint), metal: blend(COLORS.gearSoft, tint) }
      : { main: COLORS.shelf, back: COLORS.shelfBack, metal: COLORS.gearSoft }),
    [tint],
  );

  return (
    <group
      position={[fixture.x, 0, fixture.z]}
      rotation={[0, degToRad(fixture.rotation), 0]}
      {...handlers}
      onPointerOver={interactive ? (e) => { e.stopPropagation(); setHovered(true); } : undefined}
      onPointerOut={interactive ? () => setHovered(false) : undefined}
    >
      <FixtureBody type={fixture.type} colors={colors} />

      <Suspense fallback={null}>
        <Text
          font={monoLatin}
          characters={LABEL_CHARACTERS}
          position={[flip ? w / 2 : -w / 2, h + 0.06 + (LABEL_LIFT[fixture.type] ?? 0), flip ? -labelZ : labelZ]}
          rotation={[0, flip ? Math.PI : 0, 0]}
          anchorX="left"
          anchorY="bottom"
          fontSize={0.13}
          letterSpacing={0.08}
          color={COLORS.ink}
        >
          {fixture.label}
        </Text>
      </Suspense>

      {selected && <Highlight size={[w, h, d]} />}
    </group>
  );
}
