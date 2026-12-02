import { useEffect, useState } from 'react';
import { AuthGate } from './auth/AuthGate';
import { Scene } from './scene/Scene';
import { SceneErrorBoundary } from './scene/SceneErrorBoundary';
import { hasWebGL } from './scene/webgl';
import { useGearStore } from './store/useGearStore';
import { AppShell } from './ui/AppShell';

function AppContent() {
  // Probed once: each probe creates a GL context.
  const [sceneAvailable, setSceneAvailable] = useState(() => hasWebGL(location.search));
  const view = useGearStore((s) => s.view);
  const setView = useGearStore((s) => s.setView);

  // Without the 3D scene the list is the only spatial view (also after resetDemo, which selects 'explore').
  useEffect(() => {
    if (!sceneAvailable && view === 'explore') setView('list');
  }, [sceneAvailable, view, setView]);

  if (!sceneAvailable) {
    return (
      <AppShell
        scene={null}
        notice="Widok 3D niedostępny na tym urządzeniu. Używasz listy."
      />
    );
  }

  return (
    <AppShell
      scene={
        <SceneErrorBoundary onError={() => setSceneAvailable(false)}>
          <Scene />
        </SceneErrorBoundary>
      }
    />
  );
}

export default function App() {
  return (
    <AuthGate>
      <AppContent />
    </AuthGate>
  );
}
