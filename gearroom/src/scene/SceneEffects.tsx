import { useThree } from '@react-three/fiber';
import { EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useCallback, useLayoutEffect } from 'react';
import { Color } from 'three';
import { COLORS } from './layout';

/** The part of N8AOPostPass touched here (n8ao ships no types). */
interface AoPass { configuration: { gammaCorrection: boolean; transparencyAware: boolean }; autoDetectTransparency: boolean }

/** Below its knee, three's Neutral tone mapping subtracts this from every linear channel. */
const NEUTRAL_OFFSET = 0.04;

/**
 * Ambient occlusion darkens corners, the floor under fixtures and the case pockets, so gear reads as standing in
 * things rather than floating. With a composer, tone mapping runs as its last effect (the composer bypasses the
 * renderer's). Loaded lazily (Scene.tsx): the canvas renders on demand, so it asks for one frame once it is in.
 *
 * - N8AOPostPass defaults to `gammaCorrection: true` (sRGB-encoding its output; not exposed by the R3F wrapper). Colour
 *   encoding belongs to the final pass, so it is turned off. Measured on 2026-12-12 (with the settings really applied,
 *   see the callback ref): walls, floor, fixtures and background match the scene without the composer.
 * - N8AO re-renders the scene into its own non-multisampled target and ignores the composer's input, so MSAA there is
 *   wasted: anti-aliasing comes from SMAA at the end instead.
 * - Transparency awareness is off: otherwise N8AOPostPass scans the scene for transparent materials every frame and
 *   (ContactShadows is transparent) renders extra transparency passes each frame. Faded near walls and ghosts get AO
 *   from the opaque depth only; no visible difference measured.
 * - A Color background is a clear colour: the renderer never tone maps it, but the ToneMapping effect does. While the
 *   composer is mounted the background is lifted by the Neutral offset, so it still lands exactly on --bg.
 */
export function SceneEffects() {
  const invalidate = useThree((s) => s.invalidate);
  const get = useThree((s) => s.get);
  // A callback ref: the composer mounts its passes after this component's layout effects, so an object ref would
  // still be empty there and the settings would silently never apply.
  const configureAo = useCallback((pass: AoPass | null) => {
    if (!pass) return;
    pass.configuration.gammaCorrection = false;
    // n8ao turns its auto-detection off only when the value changes (2.1.1, N8AO.js:2073); `false` is already the
    // default, so writing it alone would leave detection on (a later transparent object would turn the extra passes on).
    pass.autoDetectTransparency = false;
    pass.configuration.transparencyAware = false;
    invalidate();
  }, [invalidate]);

  useLayoutEffect(() => {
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
      <N8AO ref={configureAo} aoRadius={0.3} distanceFalloff={0.5} intensity={1.6} color="#1a1c18" halfRes quality="medium" />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <SMAA />
    </EffectComposer>
  );
}
