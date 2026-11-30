import { Text, useCursor } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { Suspense, useState } from 'react';
import { configureTextBuilder } from 'troika-three-text';
import monoLatin from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff';
import monoLatinExt from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-ext-700-normal.woff';
import type { Fixture } from '../domain/types';
import { Highlight } from './Highlight';
import { COLORS, degToRad, SHELF, SHELF_BOARD } from './layout';

// Local fonts only: troika tries the user font first, then the "default" one, and would otherwise
// fetch fallbacks from a CDN. Latin covers A-Z, latin-ext covers Polish letters such as "Ł".
configureTextBuilder({ defaultFontURL: monoLatinExt });

const T = SHELF_BOARD;

export function Shelf({ fixture, selected, onSelect }: {
  fixture: Fixture;
  selected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const [hovered, setHovered] = useState(false);
  useCursor(hovered);
  const { width: w, depth: d, height: h, levelHeights } = SHELF;
  const boards = [...levelHeights, h];

  return (
    <group
      position={[fixture.x, 0, fixture.z]}
      rotation={[0, degToRad(fixture.rotation), 0]}
      onClick={onSelect}
      onPointerOver={(e) => { e.stopPropagation(); setHovered(true); }}
      onPointerOut={() => setHovered(false)}
    >
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (w / 2 - T / 2), h / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[T, h, d]} />
          <meshStandardMaterial color={COLORS.shelf} roughness={0.8} />
        </mesh>
      ))}
      {boards.map((y) => (
        <mesh key={y} position={[0, y - T / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[w - 2 * T, T, d]} />
          <meshStandardMaterial color={COLORS.shelf} roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, h / 2, -d / 2 + 0.005]} receiveShadow>
        <boxGeometry args={[w - 2 * T, h, 0.01]} />
        <meshStandardMaterial color={COLORS.shelfBack} roughness={0.9} />
      </mesh>
      {/* front edge strip on the bottom board: small accent detail */}
      <mesh position={[-w / 2 + 0.12, levelHeights[0] - T / 2, d / 2 + 0.002]}>
        <boxGeometry args={[0.16, T, 0.004]} />
        <meshBasicMaterial color={COLORS.accent} />
      </mesh>

      <Suspense fallback={null}>
        <Text
          font={monoLatin}
          characters={fixture.label}
          position={[-w / 2, h + 0.06, d / 2]}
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
