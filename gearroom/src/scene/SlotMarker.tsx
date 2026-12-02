import { Html, Line, useCursor } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useContext, useMemo, useState } from 'react';
import { Highlight } from './Highlight';
import { COLORS } from './layout';
import { LabelsReady } from './labelsReady';

type Vec3 = [number, number, number];

/** The 12 edges of a box standing on y = 0, as point pairs for a segmented line. */
function boxEdges([w, h, d]: readonly [number, number, number]): Vec3[] {
  const x = w / 2, z = d / 2;
  const c = (sx: number, y: number, sz: number): Vec3 => [sx * x, y, sz * z];
  const ring = (y: number): Vec3[] => [
    c(-1, y, -1), c(1, y, -1), c(1, y, -1), c(1, y, 1), c(1, y, 1), c(-1, y, 1), c(-1, y, 1), c(-1, y, -1),
  ];
  const posts: Vec3[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([sx, sz]) => [c(sx, 0, sz), c(sx, h, sz)]);
  return [...ring(0), ...ring(h), ...posts];
}

/**
 * Marker for a slot with no model on it. `checkedOut` draws a dashed ghost of the missing item
 * with an "{code} · {name}" label shown on hover or selection; `empty` is a quiet hit area.
 */
export function SlotMarker({ position, rotationY, size, variant, label, selected, labelVisible, onSelect }: {
  position: Vec3;
  rotationY: number;
  size: readonly [number, number, number];
  variant: 'checkedOut' | 'empty';
  label?: string;
  selected: boolean;
  labelVisible: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const labelsReady = useContext(LabelsReady);
  useCursor(hovered);
  const showGhost = variant === 'checkedOut' || hovered;
  const edges = useMemo(() => boxEdges(size), [size]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh
        position={[0, size[1] / 2, 0]}
        onClick={onSelect}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); }}
        onPointerOut={() => setHovered(false)}
      >
        <boxGeometry args={size as unknown as Vec3} />
        <meshBasicMaterial visible={false} />
      </mesh>
      {showGhost && (
        <Line
          points={edges}
          segments
          dashed
          dashSize={0.03}
          gapSize={0.025}
          lineWidth={1.25}
          color={variant === 'checkedOut' ? COLORS.ink : COLORS.gearMetal}
          raycast={() => null}
        />
      )}
      {selected && <Highlight size={size} />}
      {labelsReady && label && (labelVisible || hovered) && (
        <Html position={[0, size[1] + 0.08, 0]} center pointerEvents="none" zIndexRange={[20, 0]}>
          <div className="scene-label">{label}</div>
        </Html>
      )}
    </group>
  );
}
