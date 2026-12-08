import type { Material, Mesh, Object3D } from 'three';
import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import type { Fixture } from '../domain/types';
import { isNearWall, type Quarter } from './viewQuarter';

/** Opacity of a wall-mounted fixture on a cut-away (near) wall. */
export const FADE_OPACITY = 0.35;

/** A wall fixture on a wall between the camera and the room fades; floor fixtures never do. */
export const fadesOnNearWall = (fixture: Pick<Fixture, 'type' | 'rotation'>, q: Quarter): boolean =>
  FIXTURE_TYPES[fixture.type].wallMounted && isNearWall(fixture.rotation, q);

/** Per mesh: its original material(s) and the clone(s) shown instead, for as long as it is faded. */
const faded = new WeakMap<Object3D, { orig: Material | Material[]; shown: Material | Material[] }>();
/** Troika text meshes: opacity lives in `fillOpacity` (its material is derived and must not be cloned). */
const fadedText = new WeakMap<Object3D, number>();

interface TroikaLike { fillOpacity: number; sync: unknown }
const isText = (o: Object3D): o is Object3D & TroikaLike =>
  typeof (o as unknown as TroikaLike).sync === 'function' && typeof (o as unknown as TroikaLike).fillOpacity === 'number';

const cloneFaded = (orig: Material, opacity: number): Material => {
  const clone = orig.clone();
  clone.transparent = true;
  clone.depthWrite = false;
  // Never more opaque than the original (e.g. a ghost marker that is already see-through).
  clone.opacity = Math.min(orig.opacity, opacity);
  return clone;
};

/** The original's colour may change under the clone (a tint); everything else is fixed for a fixture's life. */
const syncColor = (clone: Material, orig: Material) => {
  const a = (clone as Material & { color?: { equals(c: unknown): boolean; copy(c: unknown): void } }).color;
  const b = (orig as Material & { color?: unknown }).color;
  if (a && b && !a.equals(b)) a.copy(b);
};

const fadeMaterials = (mesh: Mesh, opacity: number): boolean => {
  const current = mesh.material;
  const rec = faded.get(mesh);
  if (rec && rec.shown === current) {
    const origs = ([] as Material[]).concat(rec.orig);
    ([] as Material[]).concat(rec.shown).forEach((c, i) => syncColor(c, origs[i]));
    return false;
  }
  // Not faded yet, or React put a new material on the mesh meanwhile (it becomes the original).
  if (rec) ([] as Material[]).concat(rec.shown).forEach((c) => c.dispose());
  const shown = Array.isArray(current) ? current.map((m) => cloneFaded(m, opacity)) : cloneFaded(current, opacity);
  faded.set(mesh, { orig: current, shown });
  mesh.material = shown;
  return true;
};

const restoreMaterials = (mesh: Mesh): boolean => {
  const rec = faded.get(mesh);
  if (!rec) return false;
  faded.delete(mesh);
  if (mesh.material === rec.shown) mesh.material = rec.orig;
  ([] as Material[]).concat(rec.shown).forEach((c) => c.dispose());
  return true;
};

/**
 * Show `root` and everything under it at `opacity` (`on`), or as it was (`!on`). Faded meshes carry per-mesh CLONES of
 * their materials (transparent, no depth write), so a material shared with a mesh outside `root` stays opaque there;
 * the originals are put back, and the clones disposed, when `on` turns false. Text (troika) fades through its
 * `fillOpacity`. Safe to call again and again as children mount later: it touches only what changed.
 * Returns true when something changed (the caller then repaints).
 */
export function applyFade(root: Object3D, on: boolean, opacity: number): boolean {
  let changed = false;
  const visit = (o: Object3D) => {
    if (o.userData?.noFade) {
      // Not faded (e.g. the selection outline): put back what an earlier pass dimmed, for the whole subtree.
      o.traverse((c) => {
        const fadedBefore = fadedText.get(c);
        if (fadedBefore !== undefined) {
          (c as Object3D & TroikaLike).fillOpacity = fadedBefore;
          fadedText.delete(c);
          changed = true;
        } else if ((c as Mesh).isMesh) {
          changed = restoreMaterials(c as Mesh) || changed;
        }
      });
      return;
    }
    if (isText(o)) {
      const before = fadedText.get(o);
      if (on && before === undefined) {
        fadedText.set(o, o.fillOpacity);
        o.fillOpacity = Math.min(o.fillOpacity, opacity);
        changed = true;
      } else if (!on && before !== undefined) {
        o.fillOpacity = before;
        fadedText.delete(o);
        changed = true;
      }
    } else if ((o as Mesh).isMesh) {
      changed = (on ? fadeMaterials(o as Mesh, opacity) : restoreMaterials(o as Mesh)) || changed;
    }
    o.children.forEach(visit);
  };
  visit(root);
  return changed;
}
