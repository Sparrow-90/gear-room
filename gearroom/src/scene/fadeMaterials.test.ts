import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { applyFade, FADE_OPACITY } from './fadeMaterials';

const box = (m: MeshBasicMaterial | MeshStandardMaterial) => new Mesh(new BoxGeometry(), m);

describe('applyFade', () => {
  it('kryje 0.35 na klonach; oryginały nietknięte', () => {
    const orig = new MeshStandardMaterial({ color: '#ff0000' });
    const mesh = box(orig);
    const root = new Group().add(mesh);
    expect(applyFade(root, true, FADE_OPACITY)).toBe(true);
    const m = mesh.material as MeshStandardMaterial;
    expect(m).not.toBe(orig);
    expect(m.opacity).toBe(0.35);
    expect(m.transparent).toBe(true);
    expect(m.depthWrite).toBe(false);
    expect(m.color.getHex()).toBe(0xff0000);
    expect(orig.opacity).toBe(1);
    expect(orig.transparent).toBe(false);
    expect(orig.depthWrite).toBe(true);
  });

  it('wspólny materiał poza przyciemnionym korzeniem zostaje kryjący', () => {
    const shared = new MeshStandardMaterial();
    const inside = box(shared);
    const outside = box(shared);
    applyFade(new Group().add(inside), true, 0.35);
    expect(outside.material).toBe(shared);
    expect((outside.material as MeshStandardMaterial).opacity).toBe(1);
    expect(shared.opacity).toBe(1);
  });

  it('dwie siatki z jednym materiałem w korzeniu dostają własne klony', () => {
    const shared = new MeshStandardMaterial();
    const a = box(shared);
    const b = box(shared);
    applyFade(new Group().add(a, b), true, 0.35);
    expect(a.material).not.toBe(b.material);
    expect(a.material).not.toBe(shared);
    expect(b.material).not.toBe(shared);
    expect(shared.opacity).toBe(1);
  });

  it('przywraca oryginały i usuwa klony po on=false', () => {
    const orig = new MeshStandardMaterial();
    const mesh = box(orig);
    const root = new Group().add(mesh);
    applyFade(root, true, 0.35);
    const clone = mesh.material as MeshStandardMaterial;
    let disposed = false;
    clone.addEventListener('dispose', () => (disposed = true));
    expect(applyFade(root, false, 0.35)).toBe(true);
    expect(mesh.material).toBe(orig);
    expect(disposed).toBe(true);
    expect(applyFade(root, false, 0.35)).toBe(false);
  });

  it('powtórne on nic nie zmienia (bez nowych klonów)', () => {
    const mesh = box(new MeshStandardMaterial());
    const root = new Group().add(mesh);
    applyFade(root, true, 0.35);
    const clone = mesh.material;
    expect(applyFade(root, true, 0.35)).toBe(false);
    expect(mesh.material).toBe(clone);
  });

  it('obejmuje dzieci dodane później', () => {
    const root = new Group();
    applyFade(root, true, 0.35);
    const late = box(new MeshBasicMaterial());
    root.add(late);
    expect(applyFade(root, true, 0.35)).toBe(true);
    expect((late.material as MeshBasicMaterial).opacity).toBe(0.35);
  });

  it('podmieniony przez React materiał jest traktowany jako nowy oryginał', () => {
    const first = new MeshStandardMaterial();
    const mesh = box(first);
    const root = new Group().add(mesh);
    applyFade(root, true, 0.35);
    const second = new MeshStandardMaterial({ color: '#00ff00' });
    mesh.material = second;
    applyFade(root, true, 0.35);
    expect((mesh.material as MeshStandardMaterial).color.getHex()).toBe(0x00ff00);
    expect(mesh.material).not.toBe(second);
    applyFade(root, false, 0.35);
    expect(mesh.material).toBe(second);
  });

  it('nie przyciemnia bardziej niż materiał już jest przezroczysty', () => {
    const ghost = new MeshBasicMaterial({ transparent: true, opacity: 0.2 });
    const mesh = box(ghost);
    applyFade(new Group().add(mesh), true, 0.35);
    expect((mesh.material as MeshBasicMaterial).opacity).toBe(0.2);
  });

  it('dopasowuje kolor klona do zmienionego oryginału (tint)', () => {
    const orig = new MeshStandardMaterial({ color: '#ffffff' });
    const mesh = box(orig);
    const root = new Group().add(mesh);
    applyFade(root, true, 0.35);
    orig.color.set('#ff0000');
    applyFade(root, true, 0.35);
    expect((mesh.material as MeshStandardMaterial).color.getHex()).toBe(0xff0000);
  });

  it('tablica materiałów: każdy sklonowany i przywrócony', () => {
    const a = new MeshBasicMaterial();
    const b = new MeshBasicMaterial();
    const mesh = new Mesh(new BoxGeometry(), [a, b]);
    const root = new Group().add(mesh);
    applyFade(root, true, 0.35);
    const arr = mesh.material as MeshBasicMaterial[];
    expect(arr.map((m) => m.opacity)).toEqual([0.35, 0.35]);
    applyFade(root, false, 0.35);
    expect(mesh.material).toEqual([a, b]);
  });

  it('napis troika: zmienia fillOpacity i przywraca', () => {
    const text = Object.assign(new Mesh(new BoxGeometry(), new MeshBasicMaterial()), { fillOpacity: 1, sync: () => {} });
    const root = new Group().add(text);
    const mat = text.material;
    applyFade(root, true, 0.35);
    expect(text.fillOpacity).toBe(0.35);
    expect(text.material).toBe(mat);
    applyFade(root, false, 0.35);
    expect(text.fillOpacity).toBe(1);
  });

  it('obiekt z userData.noFade (i jego poddrzewo) zostaje nietknięty', () => {
    const orig = new MeshStandardMaterial();
    const inner = box(orig);
    const keep = new Group().add(inner);
    keep.userData.noFade = true;
    const other = box(new MeshStandardMaterial());
    const root = new Group().add(keep, other);
    applyFade(root, true, 0.35);
    expect(inner.material).toBe(orig);
    expect(orig.opacity).toBe(1);
    expect((other.material as MeshStandardMaterial).opacity).toBe(0.35);
  });

  it('noFade przywraca wcześniej przyciemnione', () => {
    const orig = new MeshStandardMaterial();
    const inner = box(orig);
    const keep = new Group().add(inner);
    const root = new Group().add(keep);
    applyFade(root, true, 0.35);
    expect(inner.material).not.toBe(orig);
    keep.userData.noFade = true;
    applyFade(root, true, 0.35);
    expect(inner.material).toBe(orig);
  });
});
