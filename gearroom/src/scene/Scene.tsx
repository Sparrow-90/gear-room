import { ContactShadows, Html, useCursor } from '@react-three/drei';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { assetInSlot, selectAssetView, statusLabel } from '../domain/selectors';
import type { Category, Fixture, Slot } from '../domain/types';
import { useGearStore, type Selection } from '../store/useGearStore';
import { BuildLayer } from './BuildLayer';
import { CameraRig, type CameraRigHandle } from './CameraRig';
import { Highlight } from './Highlight';
import { Fixture3D } from './Fixture3D';
import { COLORS, DEFAULT_CAMERA, degToRad, emptySlotSize, MODEL_BOUNDS, ROOM, slotPosition } from './layout';
import { AccessoryModel } from './models/AccessoryModel';
import { BatteryModel } from './models/BatteryModel';
import { CameraModel } from './models/CameraModel';
import { LensModel } from './models/LensModel';
import { LightModel } from './models/LightModel';
import { MicModel } from './models/MicModel';
import { RecorderModel } from './models/RecorderModel';
import { TripodModel } from './models/TripodModel';
import { MODELS_V2 } from './models/v2';
import { Room } from './Room';
import { SceneControls } from './SceneControls';
import { SlotMarker } from './SlotMarker';
import './Scene.css';

const MODELS_V1: Record<Category, () => ReactNode> = {
  camera: CameraModel,
  lens: LensModel,
  microphone: MicModel,
  wireless: MODELS_V2.wireless,
  light: LightModel,
  tripod: TripodModel,
  battery: BatteryModel,
  recorder: RecorderModel,
  accessory: AccessoryModel,
};

/** Preview of the v2 sketches on the shelves (?models=v2) until they are approved. */
const MODELS = new URLSearchParams(location.search).get('models') === 'v2' ? MODELS_V2 : MODELS_V1;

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
  const Model = MODELS[category];
  const size = MODEL_BOUNDS[category];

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
  const found = assetInSlot(data, slot.id);
  // Archived assets have no home slot, so they never match; the guard keeps them off the scene regardless.
  const asset = found?.status === 'ARCHIVED' ? undefined : found;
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
      size={checkedOut ? MODEL_BOUNDS[asset.category] : emptySlotSize(fixture.type)}
      variant={checkedOut ? 'checkedOut' : 'empty'}
      label={checkedOut ? `${asset.assetCode} · ${borrower?.name ?? '—'}` : undefined}
      selected={slotSelected || assetSelected}
      labelVisible={slotSelected || assetSelected}
      // A checked-out item's outline stands for the item: open its card, not the slot.
      onSelect={pick(select, checkedOut ? { kind: 'asset', id: asset.id } : { kind: 'slot', id: slot.id })}
    />
  );
}

/** frameloop="demand": repaint whenever store data, selection or the build draft changes. */
function InvalidateOnStore() {
  const invalidate = useThree((s) => s.invalidate);
  const data = useGearStore((s) => s.data);
  const selection = useGearStore((s) => s.selection);
  const build = useGearStore((s) => s.build);
  useEffect(() => invalidate(), [invalidate, data, selection, build]);
  return null;
}

/** Stable reference: drei's ContactShadows re-allocates its two render targets whenever `scale` changes identity. */
const SHADOW_SCALE: [number, number] = [ROOM.width, ROOM.depth];

/**
 * Contact shadows bake one frame per render (drei resets its frame counter on every render), so
 * subscribing to the assets and fixtures re-bakes them once when models or the saved layout change,
 * without remounting (a remount leaked the old render targets). Leaving build mode re-bakes once too, with the
 * assets back in place (the shadows are hidden while building: they would not follow the draft).
 */
function StaticContactShadows() {
  useGearStore((s) => s.data.assets);
  useGearStore((s) => s.data.fixtures);
  useGearStore((s) => s.build === null);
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
  const building = useGearStore((s) => s.build != null);
  // Build mode draws only the draft fixtures; assets are hidden so they don't confuse moving fixtures around.
  return (
    <>
      <Room />
      {building ? <BuildLayer /> : <SavedWorld />}
    </>
  );
}

function SavedWorld() {
  const fixtures = useGearStore((s) => s.data.fixtures);
  const slots = useGearStore((s) => s.data.slots);
  const selection = useGearStore((s) => s.selection);
  const select = useGearStore((s) => s.select);

  return (
    <>
      {fixtures.map((f) => (
        <group key={f.id}>
          <Fixture3D
            fixture={f}
            selected={selection?.kind === 'fixture' && selection.id === f.id}
            onClick={pick(select, { kind: 'fixture', id: f.id })}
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
  const building = useGearStore((s) => s.build != null);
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
        onPointerMissed={() => (building ? useGearStore.getState().selectDraftFixture(null) : select(null))}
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
        <group visible={!building}>
          <StaticContactShadows />
        </group>
        <InvalidateOnStore />
        <World />
        <CameraRig ref={rig} />
      </Canvas>
      <SceneControls rig={rig} />
    </div>
  );
}
