import { Edges } from '@react-three/drei';
import { COLORS } from './layout';

/** Accent-coloured box outline used for the selected object. Never intercepts pointer events; `noFade` keeps it out of the near-wall fade. */
export function Highlight({ size, position = [0, size[1] / 2, 0] }: {
  size: readonly [number, number, number];
  position?: [number, number, number];
}) {
  return (
    <mesh position={position} raycast={() => null} userData={{ noFade: true }}>
      <boxGeometry args={[size[0] + 0.04, size[1] + 0.04, size[2] + 0.04]} />
      <meshBasicMaterial visible={false} />
      <Edges color={COLORS.accent} lineWidth={2} />
    </mesh>
  );
}
