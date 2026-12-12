import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Box3, Vector3, type Group } from 'three';
import { CATEGORIES } from '../domain/categories';
import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import type { Category, FixtureType } from '../domain/types';
import { FixtureBody } from '../scene/FixtureBodies';
import { COLORS, PEGBOARD } from '../scene/layout';
import { MODELS, MODELS_BY_NAME } from '../scene/models';

/** Output size (px) of a fixture thumbnail: 2× the 72 px tile image. */
const OUT_FIXTURE = 144;
/** Output size (px) of a gear (category) thumbnail: 2× the largest place it is shown (the 96 px card header). */
const OUT_GEAR = 192;
/** Rendered at this multiple of OUT, then scaled down for smooth edges. */
const SUPER = 2;
/** Share of the image the fixture's projected bounds may fill (the rest is an even margin). */
const FILL = 0.9;
/** The scene's default iso view direction (DEFAULT_CAMERA offset) and key light. */
const VIEW_DIR = new Vector3(10, 10, 10).normalize();
const KEY_LIGHT: [number, number, number] = [4, 9, 6];
const COLORS_BODY = { main: COLORS.shelf, back: COLORS.shelfBack, metal: COLORS.gearSoft };

/**
 * Frames the body: the camera looks at its bounds' centre along the iso direction, zoomed so the bounds' projection
 * fills FILL of the square. Then the frame is scaled down to OUT px and published as a data URL on `data-png`.
 */
function Fit({ out, onDone, children }: { out: number; onDone: (png: string) => void; children: ReactNode }) {
  const ref = useRef<Group>(null);
  const { camera, gl, size, invalidate } = useThree();
  useEffect(() => {
    const id = setTimeout(() => {
      if (!ref.current) return;
      const box = new Box3().setFromObject(ref.current);
      const centre = box.getCenter(new Vector3());
      camera.position.copy(centre).addScaledVector(VIEW_DIR, 20);
      camera.lookAt(centre);
      camera.updateMatrixWorld();
      let half = 0;
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
        const p = new Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse);
        half = Math.max(half, Math.abs(p.x), Math.abs(p.y));
      }
      if ('zoom' in camera) camera.zoom = (FILL * size.width) / (2 * half);
      camera.updateProjectionMatrix();
      invalidate();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const c = document.createElement('canvas');
        c.width = out;
        c.height = out;
        const ctx = c.getContext('2d')!;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(gl.domElement, 0, 0, out, out);
        onDone(c.toDataURL('image/png'));
      }));
    }, 300);
    return () => clearTimeout(id);
  }, [camera, gl, size, invalidate, onDone, out]);
  return <group ref={ref}>{children}</group>;
}

/**
 * Wall-mounted fixtures get a piece of wall behind them (as they stand in the room): a bare hanger bar alone reads as a
 * stick. The piece spans the fixture's width plus a margin, from below its lowest part up to a little above its top.
 */
function WallPiece({ type }: { type: FixtureType }) {
  const { width: w, depth: d, height: h, wallMounted } = FIXTURE_TYPES[type];
  if (!wallMounted) return null;
  const T = 0.02;
  const from = type === 'pegboard' ? PEGBOARD.bottom - 0.15 : h - 0.9;
  const to = h + 0.15;
  return (
    <mesh position={[0, (from + to) / 2, -d / 2 - T / 2]} receiveShadow>
      <boxGeometry args={[w + 0.3, to - from, T]} />
      <meshStandardMaterial color={COLORS.wall} roughness={0.9} />
    </mesh>
  );
}

const thumbParam = () => new URLSearchParams(location.search).get('thumb') ?? '';
const GEAR_PREFIX = 'gear:';
const isCategory = (c: string): c is Category => CATEGORIES.some((x) => x.value === c);

/**
 * One category's gear model, as it stands in the room: the shelf model, or for gear that never rests on a shelf
 * (tripod, light stand) its standing model in the box. (`modelFor(c, 'shelf')` would give those two the accessory.)
 */
function GearModel({ category }: { category: Category }) {
  const Model = MODELS_BY_NAME.shelf[category] ?? MODELS_BY_NAME.stand[category] ?? MODELS.accessory;
  return <Model />;
}

/**
 * Dev-only page, saved by `npm run thumbs`: `?thumb=<fixture type>` renders one fixture body, `?thumb=gear:<category>`
 * one category's gear model; transparent background, the scene's iso look.
 */
export function Thumb() {
  const [png, setPng] = useState('');
  const param = thumbParam();
  let out: number;
  let body: ReactNode;
  if (param.startsWith(GEAR_PREFIX)) {
    const category = param.slice(GEAR_PREFIX.length);
    if (!isCategory(category)) return <p>Nieznana kategoria: {category}</p>;
    out = OUT_GEAR;
    body = <GearModel category={category} />;
  } else {
    if (!(param in FIXTURE_TYPES)) return <p>Nieznany typ: {param}</p>;
    const type = param as FixtureType;
    out = OUT_FIXTURE;
    body = <><WallPiece type={type} /><FixtureBody type={type} colors={COLORS_BODY} /></>;
  }
  return (
    <div style={{ width: out, height: out }} data-png={png}>
      <Canvas
        orthographic
        flat
        shadows
        frameloop="demand"
        dpr={SUPER}
        gl={{ alpha: true, preserveDrawingBuffer: true, antialias: true }}
        camera={{ position: [10, 10, 10], zoom: 40, near: 0.1, far: 100 }}
      >
        <ambientLight intensity={1.6} />
        <directionalLight
          position={KEY_LIGHT}
          intensity={1.8}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0005}
          shadow-camera-left={-2}
          shadow-camera-right={2}
          shadow-camera-top={3}
          shadow-camera-bottom={-1}
        />
        <Fit out={out} onDone={setPng}>{body}</Fit>
      </Canvas>
    </div>
  );
}
