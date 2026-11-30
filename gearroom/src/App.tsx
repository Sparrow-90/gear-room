import { Scene } from './scene/Scene';
import { AppShell } from './ui/AppShell';

export default function App() {
  return <AppShell scene={<Scene />} />;
}
