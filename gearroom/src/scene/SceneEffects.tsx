import { useThree } from '@react-three/fiber';
import { EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useLayoutEffect, useRef } from 'react';
import { Color } from 'three';
import { COLORS } from './layout';

/** Below its knee, three's Neutral tone mapping subtracts this from every linear channel. */
const NEUTRAL_OFFSET = 0.04;

/**
 * Ambient occlusion darkens corners, the floor under fixtures and the case pockets, so gear reads as standing in
 * things rather than floating. With a composer, tone mapping runs as its last effect (the composer bypasses the
 * renderer's). Loaded lazily (Scene.tsx): the canvas renders on demand, so it asks for one frame once it is in.
 *
 * - N8AOPostPass defaults to `gammaCorrection: true` (sRGB-encoding its output; not exposed by the R3F wrapper). Colour
 *   encoding belongs to the final pass, so it is turned off. Measured on 2026-12-09: the scene with and without the
 *   composer matches pixel for pixel on walls, floor and fixtures either way, so this is a guard, not a visible fix.
 * - N8AO re-renders the scene into its own non-multisampled target and ignores the composer's input, so MSAA there is
 *   wasted: anti-aliasing comes from SMAA at the end instead.
 * - A Color background is a clear colour: the renderer never tone maps it, but the ToneMapping effect does. While the
 *   composer is mounted the background is lifted by the Neutral offset, so it still lands exactly on --bg.
 */
export function SceneEffects() {
  const invalidate = useThree((s) => s.invalidate);
  const get = useThree((s) => s.get);
  // n8ao ships no types; only the configuration flag below is touched.
  const ao = useRef<{ configuration: { gammaCorrection: boolean } }>(null);

  useLayoutEffect(() => {
    if (ao.current) ao.current.configuration.gammaCorrection = false;
    const { scene } = get();
    const previous = scene.background;
    const bg = new Color(COLORS.bg);
    scene.background = new Color(bg.r + NEUTRAL_OFFSET, bg.g + NEUTRAL_OFFSET, bg.b + NEUTRAL_OFFSET);
    invalidate();
    return () => {
      scene.background = previous;
      invalidate();
    };
  }, [get, invalidate]);

  return (
    <EffectComposer multisampling={0}>
      <N8AO ref={ao} aoRadius={0.3} distanceFalloff={0.5} intensity={1.6} color="#1a1c18" halfRes quality="medium" />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <SMAA />
    </EffectComposer>
  );
}
