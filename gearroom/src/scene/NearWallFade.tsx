import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Group } from 'three';
import { applyFade, FADE_OPACITY } from './fadeMaterials';

/**
 * A fixture (and what stands on it) drawn translucent while `on` (a wall-mounted fixture on a cut-away wall). The fade
 * works on per-mesh material clones (see `applyFade`), so other fixtures sharing a material stay opaque.
 * It is re-applied on every commit and, while on, before every drawn frame: children that mount later (models, label
 * text, gear after a check-in) mount without re-rendering this component, but they always cause a frame.
 */
export function NearWallFade({ on, children }: { on: boolean; children: ReactNode }) {
  const ref = useRef<Group>(null);
  const invalidate = useThree((s) => s.invalidate);

  useLayoutEffect(() => {
    if (ref.current && applyFade(ref.current, on, FADE_OPACITY)) invalidate();
  });

  // On unmount put the originals back (and dispose the clones).
  useLayoutEffect(() => {
    const node = ref.current;
    return () => {
      if (node) applyFade(node, false, FADE_OPACITY);
    };
  }, []);

  useFrame(() => {
    if (on && ref.current) applyFade(ref.current, true, FADE_OPACITY);
  });

  return <group ref={ref}>{children}</group>;
}
