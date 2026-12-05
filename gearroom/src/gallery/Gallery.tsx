import { Canvas, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Group } from 'three';
import { Box3, Mesh, Vector3 } from 'three';
import { categoryLabel } from '../domain/categories';
import type { Category } from '../domain/types';
import { COLORS } from '../scene/layout';
import { boundsFor, MODELS, MODELS_BY_NAME } from '../scene/models';
import { OutlineContext } from '../scene/models/outlineContext';
import './Gallery.css';

const CATEGORIES = Object.keys(MODELS) as Category[];

/** Tolerance (m) before a measured axis counts as exceeding MODEL_BOUNDS. */
const TOLERANCE = 0.01;

type Size = [number, number, number];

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

function Measured({ children, onMeasure }: { children: ReactNode; onMeasure: (tris: number, size: Size) => void }) {
  const ref = useRef<Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const id = setTimeout(() => {
      if (!ref.current) return;
      const box = new Box3().setFromObject(ref.current);
      // Highlight is centred on the origin (bottom), so compare the symmetric extent on x and z, and the top on y.
      const sym = (min: number, max: number) => 2 * Math.max(Math.abs(min), Math.abs(max));
      onMeasure(triangles(ref.current), [sym(box.min.x, box.max.x), box.max.y, sym(box.min.z, box.max.z)]);
      // Frame the model's real extent.
      camera.lookAt(box.getCenter(new Vector3()));
      camera.updateProjectionMatrix();
      invalidate();
    }, 50);
    return () => clearTimeout(id);
  }, [onMeasure, invalidate, camera]);
  return <group ref={ref}>{children}</group>;
}

const fmt = (n: number) => n.toFixed(3);

function Cell({ category, view, edges }: { category: Category; view: string; edges: boolean }) {
  const [tris, setTris] = useState(0);
  const [size, setSize] = useState<Size | null>(null);
  const Model = MODELS_BY_NAME[category] ?? MODELS.accessory;
  const bounds = boundsFor(category);
  const onMeasure = useCallback((n: number, s: Size) => { setTris(n); setSize(s); }, []);
  const over = size !== null && size.some((v, i) => v > bounds[i] + TOLERANCE);
  return (
    <figure className="gallery-cell">
      <div className="gallery-canvas">
        <Canvas orthographic flat shadows frameloop="demand" dpr={2}
          camera={{ position: VIEWS[view] ?? VIEWS.iso, zoom: 400, near: 0.1, far: 100 }}
          onCreated={({ camera }) => camera.lookAt(0, 0.1, 0)}>
          <color attach="background" args={[COLORS.bg]} />
          <ambientLight intensity={1.6} />
          <directionalLight position={[4, 9, 6]} intensity={1.8} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
            <planeGeometry args={[0.6, 0.45]} />
            <meshStandardMaterial color={COLORS.shelf} />
          </mesh>
          <OutlineContext.Provider value={edges}>
            <Measured onMeasure={onMeasure}><Model /></Measured>
          </OutlineContext.Provider>
        </Canvas>
      </div>
      <figcaption>
        <span>{tris} tr.</span>
        <span data-testid={`measured-${category}`} data-over={over} data-size={size ? size.map((v) => v.toFixed(4)).join(',') : ''} className={over ? 'gallery-over' : undefined}>
          {size ? `${size.map(fmt).join(' × ')} m` : '…'}
        </span>
        <span>granice {bounds.join(' × ')}</span>
      </figcaption>
    </figure>
  );
}

/** Dev-only page (?gallery): every category's model with triangle count and measured size vs MODEL_BOUNDS. */
export function Gallery() {
  const params = new URLSearchParams(location.search);
  const view = params.get('view') ?? 'iso';
  const edges = params.get('edges') === '1';
  const only = params.get('only')?.split(',');
  const rows = CATEGORIES.filter((c) => !only || only.includes(c));
  return (
    <main className="gallery">
      <h1>MODELE 3D · {view.toUpperCase()} · {edges ? 'Z KRAWĘDZIAMI' : 'BEZ KRAWĘDZI'}</h1>
      <div className="gallery-grid">
        {rows.map((c) => (
          <section key={c} className="gallery-row">
            <h2>{categoryLabel(c)}</h2>
            <Cell category={c} view={view} edges={edges} />
          </section>
        ))}
      </div>
    </main>
  );
}
