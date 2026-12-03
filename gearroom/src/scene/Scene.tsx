import { ContactShadows, Html, useCursor } from '@react-three/drei';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { useContext, useEffect, useRef, useState } from 'react';
import { assetInSlot, selectAssetView, statusLabel } from '../domain/selectors';
import type { Category, Fixture, Slot } from '../domain/types';
import { useGearStore, type Selection } from '../store/useGearStore';
import { BuildLayer } from './BuildLayer';
import { CameraRig, type CameraRigHandle } from './CameraRig';
import { Highlight } from './Highlight';
import { Fixture3D } from './Fixture3D';
import { COLORS, DEFAULT_CAMERA, degToRad, emptySlotSize, MODEL_BOUNDS, ROOM, slotPosition } from './layout';
import { MODELS } from './models';
import { Room } from './Room';
import { SceneControls } from './SceneControls';
import { SlotMarker } from './SlotMarker';
import { actorName } from '../ui/actorName';
import { LabelsReady } from './labelsReady';
import { createHoverDelay, gearTooltip } from './gearTooltip.ts';
import { GearTooltip } from './GearTooltip.tsx';
import { useMediaQuery } from '../ui/useMediaQuery';
import './Scene.css';

const pick = (select: (s: Selection) => void, sel: Selection) => (e: ThreeEvent<MouseEvent>) => {
  e.stopPropagation();
  select(sel);
};

/** One delay for every gear model, so moving from one item to its neighbour shows the next tooltip at once. */
const hoverDelay = createHoverDelay();
const POINTER_QUERY = '(hover: hover) and (pointer: fine)';

function GearModel({ assetId, category, selected, attention, onSelect }: {
  assetId: string;
  category: Category;
  selected: boolean;
  attention: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [tip, setTip] = useState<{ instant: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const labelsReady = useContext(LabelsReady);
  const building = useGearStore((s) => s.build != null);
  const data = useGearStore((s) => s.data);
  const pointer = useMediaQuery(POINTER_QUERY);
  const invalidate = useThree((s) => s.invalidate);
  const canTip = pointer && labelsReady && !building;
  useCursor(hovered);
  const Model = MODELS[category];
  const size = MODEL_BOUNDS[category];

  const hoverIn = () => {
    if (!canTip || timer.current !== undefined || tip) return;
    const ms = hoverDelay.open();
    timer.current = setTimeout(() => {
      timer.current = undefined;
      setTip({ instant: ms === 0 });
    }, ms);
  };
  const hoverOut = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (tip) hoverDelay.close();
    setTip(null);
  };

  // Asset moved, checked out or scene left while hovered: no tooltip state update after unmount.
  useEffect(() => () => clearTimeout(timer.current), []);
  // frameloop="demand": render a frame so drei's <Html> positions (or drops) the tooltip.
  useEffect(() => invalidate(), [invalidate, tip]);

  const content = tip && canTip ? gearTooltip(data, assetId) : undefined;

  return (
    <group>
      <group
        onClick={onSelect}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); hoverIn(); }}
        onPointerOut={() => { setHovered(false); hoverOut(); }}
      >
        <Model />
      </group>
      {selected && <Highlight size={size} />}
      {content && (
        <Html position={[0, size[1], 0]} pointerEvents="none" zIndexRange={[30, 0]}>
          <GearTooltip content={content} instant={tip?.instant ?? false} />
        </Html>
      )}
      {attention && (
        <group position={[0, size[1] + 0.16, 0]}>
          <mesh scale={[0.07, 0.1, 0.07]} raycast={() => null}>
            <octahedronGeometry args={[1, 0]} />
            <meshBasicMaterial color={COLORS.accent} />
          </mesh>
          {labelsReady && (
            <Html position={[0, 0.14, 0]} center pointerEvents="none" zIndexRange={[20, 0]}>
              <div className="scene-label scene-label--attention">{statusLabel('NEEDS_ATTENTION')}</div>
            </Html>
          )}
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
          assetId={asset.id}
          category={asset.category}
          selected={assetSelected}
          attention={asset.status === 'NEEDS_ATTENTION'}
          onSelect={pick(select, { kind: 'asset', id: asset.id })}
        />
      </group>
    );
  }

  const checkedOut = asset?.status === 'CHECKED_OUT';
  const loan = checkedOut ? selectAssetView(data, asset.id)?.loan : undefined;
  return (
    <SlotMarker
      position={position}
      rotationY={rotationY}
      size={checkedOut ? MODEL_BOUNDS[asset.category] : emptySlotSize(fixture.type)}
      variant={checkedOut ? 'checkedOut' : 'empty'}
      label={checkedOut ? `${asset.assetCode} · ${loan ? actorName(data, loan.borrowerId) : '—'}` : undefined}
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
  // drei <Html> labels mount only after canvas init (see LabelsReady).
  const [labelsReady, setLabelsReady] = useState(false);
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
        onCreated={() => setLabelsReady(true)}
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
        <LabelsReady.Provider value={labelsReady}>
          <World />
        </LabelsReady.Provider>
        <CameraRig ref={rig} />
      </Canvas>
      <SceneControls rig={rig} />
    </div>
  );
}
