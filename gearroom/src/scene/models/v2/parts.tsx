import { Edges } from '@react-three/drei';
import { createContext, useContext } from 'react';
import { CylinderGeometry, LatheGeometry, MeshBasicMaterial, MeshStandardMaterial, Shape, ExtrudeGeometry, Vector2 } from 'three';
import { COLORS } from '../../layout';

/** Shared materials: one instance per look, reused by every v2 model (no per-mesh allocations). */
export const MAT = {
  body: new MeshStandardMaterial({ color: COLORS.gear, roughness: 0.62 }),
  rubber: new MeshStandardMaterial({ color: COLORS.gearSoft, roughness: 0.95 }),
  metal: new MeshStandardMaterial({ color: COLORS.gearMetal, roughness: 0.35, metalness: 0.5 }),
  glass: new MeshStandardMaterial({ color: COLORS.gearSoft, roughness: 0.15, metalness: 0.35 }),
  light: new MeshStandardMaterial({ color: COLORS.shelf, roughness: 0.4, emissive: COLORS.shelf, emissiveIntensity: 0.25 }),
  accent: new MeshBasicMaterial({ color: COLORS.accent }),
};

/** Whether v2 models draw thin technical-drawing edges (toggled per gallery / scene). */
export const OutlineContext = createContext(false);

/** Thin edge lines on the parent mesh when outlines are on. Dark parts get a lighter line so the form reads. */
export function Ed({ light = false }: { light?: boolean }) {
  const on = useContext(OutlineContext);
  if (!on) return null;
  return <Edges threshold={25} color={light ? COLORS.ink : COLORS.gearMetal} lineWidth={1} />;
}

/** Lathe (turned) geometry from [radius, y] pairs, bottom to top. */
export function lathe(profile: [number, number][], segments = 40): LatheGeometry {
  return new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments);
}

/** A ribbed (knurled) ring: cylinder whose rim vertices alternate between two radii. */
export function knurl(radius: number, height: number, ribs = 36, depth = 0.006): CylinderGeometry {
  const g = new CylinderGeometry(radius, radius, height, ribs * 2, 1, true);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const step = Math.round(((a + Math.PI) / (2 * Math.PI)) * ribs * 2);
    const r = step % 2 === 0 ? radius : radius - depth;
    pos.setXYZ(i, Math.cos(a) * r, pos.getY(i), Math.sin(a) * r);
  }
  g.computeVertexNormals();
  return g;
}

/** Extrude a 2D outline (x, y points) along +z by `depth`, with a small bevel; centred on z. */
export function extrude(points: [number, number][], depth: number, bevel = 0.006): ExtrudeGeometry {
  const s = new Shape(points.map(([x, y]) => new Vector2(x, y)));
  const g = new ExtrudeGeometry(s, {
    depth: depth - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return g;
}
