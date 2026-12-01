import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Group } from 'three';
import { Box3, Mesh, Vector3 } from 'three';
import { categoryLabel } from '../domain/categories';
import type { Category } from '../domain/types';
import { COLORS, MODEL_BOUNDS } from '../scene/layout';
import { AccessoryModel } from '../scene/models/AccessoryModel';
import { BatteryModel } from '../scene/models/BatteryModel';
import { CameraModel } from '../scene/models/CameraModel';
import { LensModel } from '../scene/models/LensModel';
import { LightModel } from '../scene/models/LightModel';
import { MicModel } from '../scene/models/MicModel';
import { RecorderModel } from '../scene/models/RecorderModel';
import { TripodModel } from '../scene/models/TripodModel';
import { MODELS_V2 } from '../scene/models/v2';
import { OutlineContext } from '../scene/models/v2/parts';
import './Gallery.css';

const MODELS_V1: Record<Category, () => ReactNode> = {
  camera: CameraModel, lens: LensModel, microphone: MicModel, light: LightModel,
  tripod: TripodModel, battery: BatteryModel, recorder: RecorderModel, accessory: AccessoryModel,
};
const CATEGORIES = Object.keys(MODELS_V1) as Category[];

/** Camera direction per view: iso matches the scene's default offset (10, 10, 10). */
const VIEWS: Record<string, [number, number, number]> = {
  iso: [10, 10, 10],
  front: [0, 3, 10],
  back: [-6, 5, -10],
  side: [10, 4, 0],
};

function triangles(root: Group): number {
  let n = 0;
  root.traverse((o) => {
    if (o instanceof Mesh) {
      const g = o.geometry;
      n += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
  });
  return Math.round(n);
}

function Measured({ children, onCount }: { children: ReactNode; onCount: (n: number) => void }) {
  const ref = useRef<Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const id = setTimeout(() => {
      if (!ref.current) return;
      onCount(triangles(ref.current));
      // Frame the model's real extent (v2 shapes may differ from the v1 bounds).
      const box = new Box3().setFromObject(ref.current);
      const c = box.getCenter(new Vector3());
      camera.lookAt(c);
      camera.updateProjectionMatrix();
      invalidate();
    }, 50);
    return () => clearTimeout(id);
  }, [onCount, invalidate, camera]);
  return <group ref={ref}>{children}</group>;
}

function Cell({ category, version, view, edges }: { category: Category; version: 1 | 2; view: string; edges: boolean }) {
  const Model = (version === 1 ? MODELS_V1 : MODELS_V2)[category];
  const [tris, setTris] = useState(0);
  const h = MODEL_BOUNDS[category][1];
  return (
    <figure className="gallery-cell">
      <div className="gallery-canvas">
        <Canvas orthographic flat shadows frameloop="demand" dpr={2}
          camera={{ position: VIEWS[view] ?? VIEWS.iso, zoom: 400, near: 0.1, far: 100 }}
          onCreated={({ camera }) => camera.lookAt(0, h / 2, 0)}>
          <color attach="background" args={[COLORS.bg]} />
          <ambientLight intensity={1.6} />
          <directionalLight position={[4, 9, 6]} intensity={1.8} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
            <planeGeometry args={[0.6, 0.45]} />
            <meshStandardMaterial color={COLORS.shelf} />
          </mesh>
          <OutlineContext.Provider value={edges}>
            <Measured onCount={setTris}><Model /></Measured>
          </OutlineContext.Provider>
        </Canvas>
      </div>
      <figcaption>
        <span>{version === 1 ? 'OBECNY' : 'SZKIC v2'}</span>
        <span>{tris} tr.</span>
      </figcaption>
    </figure>
  );
}

/** Dev-only page (?gallery): v1 next to v2 for every category, used for approval screenshots. */
export function Gallery() {
  const params = new URLSearchParams(location.search);
  const view = params.get('view') ?? 'iso';
  const edges = params.get('edges') === '1';
  const only = params.get('only')?.split(',') as Category[] | undefined;
  const cats = only ?? CATEGORIES;
  return (
    <main className="gallery">
      <h1>MODELE 3D · {view.toUpperCase()} · {edges ? 'Z KRAWĘDZIAMI' : 'BEZ KRAWĘDZI'}</h1>
      <div className="gallery-grid">
        {cats.map((c) => (
          <section key={c} className="gallery-row">
            <h2>{categoryLabel(c)}</h2>
            <Cell category={c} version={1} view={view} edges={edges} />
            <Cell category={c} version={2} view={view} edges={edges} />
          </section>
        ))}
      </div>
    </main>
  );
}
