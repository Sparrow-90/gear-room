import { useThree } from '@react-three/fiber';
import { EffectComposer, N8AO, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useEffect } from 'react';

/**
 * Ambient occlusion darkens corners, the floor under fixtures and the case pockets, so gear reads as standing in
 * things rather than floating. With a composer, tone mapping runs as its last effect (the renderer's is bypassed).
 * Loaded lazily (Scene.tsx): the canvas renders on demand, so it asks for one frame once the composer is in.
 */
export function SceneEffects() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [invalidate]);
  return (
    <EffectComposer multisampling={4}>
      <N8AO aoRadius={0.3} distanceFalloff={0.5} intensity={1.6} color="#1a1c18" halfRes quality="medium" />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
    </EffectComposer>
  );
}
