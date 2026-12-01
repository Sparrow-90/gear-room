import { ContactShadows, Html, useCursor } from '@react-three/drei';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { assetInSlot, selectAssetView, statusLabel } from '../domain/selectors';
import type { Category, Fixture, Slot } from '../domain/types';
import { useGearStore, type Selection } from '../store/useGearStore';
import { CameraRig, type CameraRigHandle } from './CameraRig';
import { Highlight } from './Highlight';
import { COLORS, DEFAULT_CAMERA, degToRad, MODEL_BOUNDS, ROOM, SHELF, slotPosition } from './layout';
import { CameraModel } from './models/CameraModel';
import { LensModel } from './models/LensModel';
import { MicModel } from './models/MicModel';
import { Room } from './Room';
import { SceneControls } from './SceneControls';
import { Shelf } from './Shelf';
import { SlotMarker } from './SlotMarker';
import './Scene.css';

/** Size of the stand-in box for categories that have no model of their own yet. */
const PLACEHOLDER_BOUNDS = [0.3, 0.2, 0.3] as const;

function PlaceholderModel() {
  const [w, h, d] = PLACEHOLDER_BOUNDS;
  return (
    <mesh position={[0, h / 2, 0]} castShadow>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial color={COLORS.gear} roughness={0.6} />
    </mesh>
  );
}

const MODELS: Partial<Record<Category, () => ReactNode>> = {
  camera: CameraModel,
  lens: LensModel,
  microphone: MicModel,
};

const modelBounds = (c: Category): readonly [number, number, number] =>
  c in MODEL_BOUNDS ? MODEL_BOUNDS[c as keyof typeof MODEL_BOUNDS] : PLACEHOLDER_BOUNDS;

/** Footprint used for slots that have no asset assigned at all. */
const EMPTY_SLOT: [number, number, number] = [SHELF.width / 3 - 0.08, 0.25, SHELF.depth - 0.1];

const pick = (select: (s: Selection) => void, sel: Selection) => (e: ThreeEvent<MouseEvent>) => {
  e.stopPropagation();
  select(sel);
};

function GearModel({ category, selected, attention, onSelect }: {
  category: Category;
  selected: boolean;
  attention: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const [hovered, setHovered] = useState(false);
  useCursor(hovered);
  const Model = MODELS[category] ?? PlaceholderModel;
  const size = modelBounds(category);

  return (
    <group>
      <group
        onClick={onSelect}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); }}
        onPointerOut={() => setHovered(false)}
      >
        <Model />
      </group>
      {selected && <Highlight size={size} />}
      {attention && (
        <group position={[0, size[1] + 0.16, 0]}>
          <mesh scale={[0.07, 0.1, 0.07]} raycast={() => null}>
            <octahedronGeometry args={[1, 0]} />
            <meshBasicMaterial color={COLORS.accent} />
          </mesh>
          <Html position={[0, 0.14, 0]} center pointerEvents="none" zIndexRange={[20, 0]}>
            <div className="scene-label scene-label--attention">{statusLabel('NEEDS_ATTENTION')}</div>
          </Html>
        </group>
      )}
    </group>
  );
}

function SlotContent({ fixture, slot }: { fixture: Fixture; slot: Slot }) {
  const data = useGearStore((s) => s.data);
  const selection = useGearStore((s) => s.selection);
  const select = useGearStore((s) => s.select);
  const asset = assetInSlot(data, slot.id);
  const position = slotPosition(fixture, slot);
  const rotationY = degToRad(fixture.rotation);
  const slotSelected = selection?.kind === 'slot' && selection.id === slot.id;
  const assetSelected = !!asset && selection?.kind === 'asset' && selection.id === asset.id;

  if (asset && (asset.status === 'AVAILABLE' || asset.status === 'NEEDS_ATTENTION')) {
    return (
      <group position={position} rotation={[0, rotationY, 0]}>
        <GearModel
          category={asset.category}
          selected={assetSelected}
          attention={asset.status === 'NEEDS_ATTENTION'}
          onSelect={pick(select, { kind: 'asset', id: asset.id })}
        />
      </group>
    );
  }

  const checkedOut = asset?.status === 'CHECKED_OUT';
  const borrower = checkedOut ? selectAssetView(data, asset.id)?.borrower : undefined;
  return (
    <SlotMarker
      position={position}
      rotationY={rotationY}
      size={checkedOut ? modelBounds(asset.category) : EMPTY_SLOT}
      variant={checkedOut ? 'checkedOut' : 'empty'}
      label={checkedOut ? `${asset.assetCode} · ${borrower?.name ?? '—'}` : undefined}
      selected={slotSelected || assetSelected}
      labelVisible={slotSelected || assetSelected}
      // A checked-out item's outline stands for the item: open its card, not the slot.
      onSelect={pick(select, checkedOut ? { kind: 'asset', id: asset.id } : { kind: 'slot', id: slot.id })}
    />
  );
}

/** frameloop="demand": repaint whenever store data or selection changes. */
function InvalidateOnStore() {
  const invalidate = useThree((s) => s.invalidate);
  const data = useGearStore((s) => s.data);
  const selection = useGearStore((s) => s.selection);
  useEffect(() => invalidate(), [invalidate, data, selection]);
  return null;
}

/** Stable reference: drei's ContactShadows re-allocates its two render targets whenever `scale` changes identity. */
const SHADOW_SCALE: [number, number] = [ROOM.width, ROOM.depth];

/**
 * Contact shadows bake one frame per render (drei resets its frame counter on every render), so
 * subscribing to the assets re-bakes them once when models on the shelves change, without remounting
 * (a remount leaked the old render targets).
 */
function StaticContactShadows() {
  useGearStore((s) => s.data.assets);
  return (
    <ContactShadows
      frames={1}
      position={[0, 0.002, 0]}
      scale={SHADOW_SCALE}
      resolution={512}
      blur={2.2}
      far={2.5}
      opacity={0.35}
    />
  );
}

function World() {
  const fixtures = useGearStore((s) => s.data.fixtures);
  const slots = useGearStore((s) => s.data.slots);
  const selection = useGearStore((s) => s.selection);
  const select = useGearStore((s) => s.select);

  return (
    <>
      <Room />
      {fixtures.map((f) => (
        <group key={f.id}>
          <Shelf
            fixture={f}
            selected={selection?.kind === 'fixture' && selection.id === f.id}
            onSelect={pick(select, { kind: 'fixture', id: f.id })}
          />
          {slots.filter((s) => s.fixtureId === f.id).map((s) => (
            <SlotContent key={s.id} fixture={f} slot={s} />
          ))}
        </group>
      ))}
    </>
  );
}

export function Scene() {
  const select = useGearStore((s) => s.select);
  const rig = useRef<CameraRigHandle>(null);
  const half = Math.max(ROOM.width, ROOM.depth) / 2 + 1;

  return (
    <div
      className="scene"
      role="region"
      aria-label="Widok 3D magazynu: regały i sprzęt. Pełna lista sprzętu dostępna z klawiatury w zakładce LISTA."
    >
      <Canvas
        orthographic
        shadows
        frameloop="demand"
        flat
        dpr={[1, 2]}
        camera={{ position: DEFAULT_CAMERA.position, zoom: DEFAULT_CAMERA.zoom, near: 0.1, far: 100 }}
        onPointerMissed={() => select(null)}
      >
        <color attach="background" args={[COLORS.bg]} />
        <ambientLight intensity={1.6} />
        <directionalLight
          position={[4, 9, 6]}
          intensity={1.8}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0005}
          shadow-camera-left={-half}
          shadow-camera-right={half}
          shadow-camera-top={half}
          shadow-camera-bottom={-half}
          shadow-camera-near={0.5}
          shadow-camera-far={30}
        />
        <StaticContactShadows />
        <InvalidateOnStore />
        <World />
        <CameraRig ref={rig} />
      </Canvas>
      <SceneControls rig={rig} />
    </div>
  );
}
