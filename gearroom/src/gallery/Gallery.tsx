import { Canvas, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Group } from 'three';
import { Box3, Mesh, Vector3 } from 'three';
import { categoryLabel } from '../domain/categories';
import type { Category, Mount } from '../domain/types';
import { COLORS, PEGBOARD } from '../scene/layout';
import { boundsFor, hangsDown, MODELS, MODELS_BY_MOUNT, MODELS_BY_NAME } from '../scene/models';
import { OutlineContext } from '../scene/models/outlineContext';
import './Gallery.css';

/** Every (category, mount) pair that has its own model: shelf models first, then hanging ones (hook, peg), then standing ones (box). */
const ENTRIES = (Object.keys(MODELS_BY_MOUNT) as Mount[]).flatMap((mount) =>
  (Object.keys(MODELS_BY_MOUNT[mount]) as Category[]).map((category) => ({ category, mount })));

/** A hanging model may rise this much above its origin (spigot, headband), inside the Highlight margin. */
const HANG_RISE = 0.02;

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

function Measured({ children, hanging, onMeasure }: { children: ReactNode; hanging: boolean; onMeasure: (tris: number, size: Size, rise: number, minZ: number, minY: number) => void }) {
  const ref = useRef<Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const id = setTimeout(() => {
      if (!ref.current) return;
      const box = new Box3().setFromObject(ref.current);
      // Highlight is centred on the origin, so compare the symmetric extent on x and z; on y the top (shelf models,
      // origin at the bottom) or the drop below the origin (hanging models, origin at the top).
      const sym = (min: number, max: number) => 2 * Math.max(Math.abs(min), Math.abs(max));
      const h = hanging ? -box.min.y : box.max.y;
      onMeasure(triangles(ref.current), [sym(box.min.x, box.max.x), h, sym(box.min.z, box.max.z)], hanging ? box.max.y : 0, box.min.z, box.min.y);
      // Frame the model's real extent.
      camera.lookAt(box.getCenter(new Vector3()));
      camera.updateProjectionMatrix();
      invalidate();
    }, 50);
    return () => clearTimeout(id);
  }, [onMeasure, hanging, invalidate, camera]);
  return <group ref={ref}>{children}</group>;
}

const fmt = (n: number) => n.toFixed(3);

function Cell({ category, mount, view, edges }: { category: Category; mount: Mount; view: string; edges: boolean }) {
  const [tris, setTris] = useState(0);
  const [size, setSize] = useState<Size | null>(null);
  const [rise, setRise] = useState(0);
  const Model = MODELS_BY_NAME[mount][category] ?? MODELS.accessory;
  const hanging = hangsDown(category, mount);
  const bounds = boundsFor(category, mount);
  const [minZ, setMinZ] = useState(0);
  const [minY, setMinY] = useState(0);
  const onMeasure = useCallback((n: number, s: Size, r: number, z: number, y: number) => { setTris(n); setSize(s); setRise(r); setMinZ(z); setMinY(y); }, []);
  // A peg model must keep its back in front of the board face.
  const back = mount === 'peg' && minZ < PEGBOARD.boardFront + 0.005;
  // A box model stands on the compartment floor: nothing may reach below its origin.
  const sinks = mount === 'stand' && minY < -0.002;
  const over = size !== null && (size.some((v, i) => v > bounds[i] + TOLERANCE) || rise > HANG_RISE + 0.001 || back || sinks);
  const testId = mount === 'shelf' ? `measured-${category}` : `measured-${category}-${mount}`;
  return (
    <figure className="gallery-cell">
      <div className="gallery-canvas">
        <Canvas orthographic flat shadows frameloop="demand" dpr={2}
          camera={{ position: VIEWS[view] ?? VIEWS.iso, zoom: mount === 'hook' || mount === 'stand' ? 190 : mount === 'peg' ? 380 : 400, near: 0.1, far: 100 }}
          onCreated={({ camera }) => camera.lookAt(0, 0.1, 0)}>
          <color attach="background" args={[COLORS.bg]} />
          <ambientLight intensity={1.6} />
          <directionalLight position={[4, 9, 6]} intensity={1.8} />
          {mount === 'peg' ? (
            // A piece of board behind the peg (its front face at PEGBOARD.boardFront) and a peg out to the hang point.
            <>
              <mesh position={[0, -0.18, PEGBOARD.boardFront - PEGBOARD.thickness / 2]}>
                <boxGeometry args={[0.3, 0.46, PEGBOARD.thickness]} />
                <meshStandardMaterial color={COLORS.shelf} />
              </mesh>
              <mesh position={[0, -PEGBOARD.pegR, (PEGBOARD.boardFront + PEGBOARD.pegTipZ) / 2]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[PEGBOARD.pegR, PEGBOARD.pegR, PEGBOARD.pegTipZ - PEGBOARD.boardFront, 10]} />
                <meshStandardMaterial color={COLORS.gearSoft} />
              </mesh>
            </>
          ) : hanging ? (
            // A short piece of hanger bar at the origin and the floor below the model's drop.
            <>
              <mesh position={[0, -0.004, -0.005]}>
                <boxGeometry args={[0.3, 0.008, 0.11]} />
                <meshStandardMaterial color={COLORS.gearSoft} />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -bounds[1] - 0.05, 0]}>
                <planeGeometry args={[0.6, 0.45]} />
                <meshStandardMaterial color={COLORS.shelf} />
              </mesh>
            </>
          ) : (
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
              <planeGeometry args={[0.6, 0.45]} />
              <meshStandardMaterial color={COLORS.shelf} />
            </mesh>
          )}
          <OutlineContext.Provider value={edges}>
            <Measured hanging={hanging} onMeasure={onMeasure}><Model /></Measured>
          </OutlineContext.Provider>
        </Canvas>
      </div>
      <figcaption>
        <span>{tris} tr.</span>
        <span data-testid={testId} data-over={over} data-size={size ? size.map((v) => v.toFixed(4)).join(',') : ''} className={over ? 'gallery-over' : undefined}>
          {size ? `${size.map(fmt).join(' × ')} m` : '…'}
        </span>
        <span>granice {bounds.join(' × ')}{hanging ? ` · wisi, nad osią ${fmt(rise)}` : ''}{mount === 'peg' ? ` · tył z ${fmt(minZ)} (płyta ${fmt(PEGBOARD.boardFront)})` : ''}{mount === 'stand' ? ` · spód y ${fmt(minY)}` : ''}</span>
      </figcaption>
    </figure>
  );
}

/** Dev-only page (?gallery): every category's model (per mount) with triangle count and measured size vs MODEL_BOUNDS. */
export function Gallery() {
  const params = new URLSearchParams(location.search);
  const view = params.get('view') ?? 'iso';
  const edges = params.get('edges') === '1';
  const only = params.get('only')?.split(',');
  const rows = ENTRIES.filter((e) => !only || only.includes(e.category));
  return (
    <main className="gallery">
      <h1>MODELE 3D · {view.toUpperCase()} · {edges ? 'Z KRAWĘDZIAMI' : 'BEZ KRAWĘDZI'}</h1>
      <div className="gallery-grid">
        {rows.map(({ category, mount }) => (
          <section key={`${mount}:${category}`} className="gallery-row">
            <h2>{categoryLabel(category)}{mount === 'stand' ? ' · stojący (box)' : mount !== 'shelf' ? ' · wiszący' : ''}</h2>
            <Cell category={category} mount={mount} view={view} edges={edges} />
          </section>
        ))}
      </div>
    </main>
  );
}
