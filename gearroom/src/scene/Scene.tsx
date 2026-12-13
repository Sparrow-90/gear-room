import { ContactShadows, Environment, Html, Lightformer, useCursor } from '@react-three/drei';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { memo, Suspense, useContext, useEffect, useRef, useState } from 'react';
import { optionalLazy } from './optionalLazy';
import { type Group, NeutralToneMapping } from 'three';
import { assetInSlot, selectAssetView, statusLabel } from '../domain/selectors';
import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import type { Category, Fixture, Mount, Slot } from '../domain/types';
import { useGearStore, type Selection } from '../store/useGearStore';
import { BuildLayer } from './BuildLayer';
import { CameraRig, type CameraRigHandle } from './CameraRig';
import { Highlight } from './Highlight';
import { Fixture3D } from './Fixture3D';
import { attentionMarkerOffset, attentionMarkers, attentionTagSide } from './fixtureLabel';
import { NearWallFade } from './NearWallFade';
import { fadesOnNearWall } from './fadeMaterials';
import { COLORS, DEFAULT_CAMERA, degToRad, emptySlotSize, ROOM, slotPosition } from './layout';
import { boundsFor, hangsDown, MODELS, MODELS_BY_NAME } from './models';
import { Room } from './Room';
import { SceneControls } from './SceneControls';
import { SlotMarker } from './SlotMarker';
import { actorName } from '../ui/actorName';
import { LabelsReady } from './labelsReady';
import { createHoverDelay, gearTooltip } from './tooltipModel';
import { GearTooltip } from './GearTooltip';
import { useHoverTip, useTipPresence } from './useHoverTip';
import { useMediaQuery } from '../ui/useMediaQuery';
import { BuildLibrary } from '../ui/BuildLibrary';
import './Scene.css';

const pick = (select: (s: Selection) => void, sel: Selection) => (e: ThreeEvent<MouseEvent>) => {
  e.stopPropagation();
  select(sel);
};

/** One delay for every gear model, so moving from one item to its neighbour shows the next tooltip at once. */
const hoverDelay = createHoverDelay();
const POINTER_QUERY = '(hover: hover) and (pointer: fine)';

/**
 * The hover tooltip, mounted only while it is shown: only then does it read the store (a gear model itself does not
 * re-render on every data change).
 */
function GearTip({ assetId, height, instant, leaving }: { assetId: string; height: number; instant: boolean; leaving: boolean }) {
  const data = useGearStore((s) => s.data);
  const content = gearTooltip(data, assetId);
  if (!content) return null;
  return (
    // Below the scene controls (z-index 30), so the tooltip never covers them.
    <Html position={[0, height, 0]} pointerEvents="none" zIndexRange={[25, 0]}>
      <GearTooltip content={content} instant={instant} leaving={leaving} />
    </Html>
  );
}

/**
 * Mounted only outside build mode (SavedWorld), so no tooltip ever shows while building. A hanging model (hook or peg slot)
 * extends down from the slot point, so its outline sits below it and the tooltip at its top. Its attention marker
 * (see attentionMarkerOffset) carries the „Wymaga uwagi” tag beside it, centred on the diamond and on the side where
 * the fixture label rises (attentionTagSide), so the tag stays clear of the label, which keeps clear of the markers
 * (fixtureLabelY).
 */
function GearModel({ assetId, category, mount, topRow, selected, attention, tagSide, pointer, onSelect }: {
  assetId: string;
  category: Category;
  mount: Mount;
  /** The slot is on its fixture's top level. */
  topRow: boolean;
  selected: boolean;
  attention: boolean;
  /** Side of the attention diamond its tag takes. */
  tagSide: 'left' | 'right';
  /** A fine pointer that can hover (desktop); queried once for the whole scene. */
  pointer: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const labelsReady = useContext(LabelsReady);
  const invalidate = useThree((s) => s.invalidate);
  const canTip = pointer && labelsReady;
  const { tip, hoverIn, hoverOut } = useHoverTip(canTip, hoverDelay);
  const shownTip = useTipPresence(tip, hoverDelay);
  const tipShown = shownTip !== null;
  const tipLeaving = shownTip?.leaving ?? false;
  useCursor(hovered);
  const Model = MODELS_BY_NAME[mount][category] ?? MODELS_BY_NAME.shelf[category] ?? MODELS.accessory;
  const size = boundsFor(category, mount);
  const hanging = hangsDown(category, mount);
  const top = hanging ? 0 : size[1];

  // frameloop="demand": render a frame so drei's <Html> positions (or drops) the tooltip.
  useEffect(() => invalidate(), [invalidate, tipShown, tipLeaving]);

  return (
    <group>
      <group
        onClick={onSelect}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); hoverIn(); }}
        onPointerOut={() => { setHovered(false); hoverOut(); }}
      >
        <Model />
      </group>
      {selected && <Highlight size={size} position={[0, top - size[1] / 2, 0]} />}
      {shownTip && canTip && <GearTip assetId={assetId} height={top} instant={shownTip.instant} leaving={tipLeaving} />}
      {attention && (
        <group position={[0, attentionMarkerOffset(category, mount, topRow), 0]}>
          <mesh scale={[0.07, 0.1, 0.07]} raycast={() => null}>
            <octahedronGeometry args={[1, 0]} />
            <meshBasicMaterial color={COLORS.accent} />
          </mesh>
          {labelsReady && (
            <Html pointerEvents="none" zIndexRange={[20, 0]}>
              <div className={`scene-label scene-label--attention scene-label--beside-${tagSide}`}>{statusLabel('NEEDS_ATTENTION')}</div>
            </Html>
          )}
        </group>
      )}
    </group>
  );
}

function SlotContent({ fixture, slot, pointer }: { fixture: Fixture; slot: Slot; pointer: boolean }) {
  const data = useGearStore((s) => s.data);
  const selection = useGearStore((s) => s.selection);
  const select = useGearStore((s) => s.select);
  const shownQuarter = useGearStore((s) => s.shownQuarter);
  const found = assetInSlot(data, slot.id);
  // Archived assets have no home slot, so they never match; the guard keeps them off the scene regardless.
  const asset = found?.status === 'ARCHIVED' ? undefined : found;
  const position = slotPosition(fixture, slot);
  const mount = FIXTURE_TYPES[fixture.type].mount;
  const rotationY = degToRad(fixture.rotation);
  const slotSelected = selection?.kind === 'slot' && selection.id === slot.id;
  const assetSelected = !!asset && selection?.kind === 'asset' && selection.id === asset.id;

  if (asset && (asset.status === 'AVAILABLE' || asset.status === 'NEEDS_ATTENTION')) {
    return (
      <group position={position} rotation={[0, rotationY, 0]}>
        <GearModel
          assetId={asset.id}
          category={asset.category}
          mount={mount}
          topRow={slot.level === FIXTURE_TYPES[fixture.type].levels}
          selected={assetSelected}
          attention={asset.status === 'NEEDS_ATTENTION'}
          tagSide={attentionTagSide(fixture.rotation, shownQuarter)}
          pointer={pointer}
          onSelect={pick(select, { kind: 'asset', id: asset.id })}
        />
      </group>
    );
  }

  const checkedOut = asset?.status === 'CHECKED_OUT';
  const loan = checkedOut ? selectAssetView(data, asset.id)?.loan : undefined;
  const size = checkedOut ? boundsFor(asset.category, mount) : emptySlotSize(fixture.type);
  // A hook or peg slot's ghost hangs from the slot point (an empty one too), so the marker box starts h below it;
  // shelf and box (stand) slots stand on their floor.
  const hanging = checkedOut ? hangsDown(asset.category, mount) : mount === 'hook' || mount === 'peg';
  return (
    <SlotMarker
      position={hanging ? [position[0], position[1] - size[1], position[2]] : position}
      rotationY={rotationY}
      size={size}
      variant={checkedOut ? 'checkedOut' : 'empty'}
      label={checkedOut ? `${asset.assetCode} · ${loan ? actorName(data, loan.borrowerId) : '—'}` : undefined}
      selected={slotSelected || assetSelected}
      labelVisible={slotSelected || assetSelected}
      // A checked-out item's outline stands for the item: open its card, not the slot.
      onSelect={pick(select, checkedOut ? { kind: 'asset', id: asset.id } : { kind: 'slot', id: slot.id })}
    />
  );
}

/** frameloop="demand": repaint whenever store data, selection, the build draft or the shown view quarter changes. */
function InvalidateOnStore() {
  const invalidate = useThree((s) => s.invalidate);
  const data = useGearStore((s) => s.data);
  const selection = useGearStore((s) => s.selection);
  const build = useGearStore((s) => s.build);
  const shownQuarter = useGearStore((s) => s.shownQuarter);
  useEffect(() => invalidate(), [invalidate, data, selection, build, shownQuarter]);
  return null;
}

/** Stable reference: drei's ContactShadows re-allocates its two render targets whenever `scale` changes identity. */
const SHADOW_SCALE: [number, number] = [ROOM.width, ROOM.depth];
/** Key light for the default view; its group turns with the view (CameraRig), so fixtures are lit and shadowed alike in each quarter. */
const KEY_LIGHT: [number, number, number] = [4, 9, 6];

/**
 * Contact shadows bake one frame per render (drei resets its frame counter on every render), so
 * subscribing to the assets and fixtures re-bakes them once when models or the saved layout change,
 * without remounting (a remount leaked the old render targets). Leaving build mode re-bakes once too, with the
 * assets back in place (the shadows are hidden while building: they would not follow the draft).
 */
function StaticContactShadows() {
  useGearStore((s) => s.data.assets);
  useGearStore((s) => s.data.fixtures);
  const idle = useGearStore((s) => s.build === null);
  return (
    <ContactShadows
      // Never bake while building: the shadows are only hidden then, and a bake would capture the floor grid (and
      // the draft), which then showed on the floor after leaving build mode. Leaving it bakes once, without the grid.
      frames={idle ? 1 : 0}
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
  const data = useGearStore((s) => s.data);
  const { fixtures, slots } = data;
  const selection = useGearStore((s) => s.selection);
  const select = useGearStore((s) => s.select);
  const pointer = useMediaQuery(POINTER_QUERY);
  const shownQuarter = useGearStore((s) => s.shownQuarter);

  return (
    <>
      {fixtures.map((f) => (
        <NearWallFade key={f.id} on={fadesOnNearWall(f, shownQuarter)}>
          <Fixture3D
            fixture={f}
            selected={selection?.kind === 'fixture' && selection.id === f.id}
            attentionMarkers={attentionMarkers(data, f)}
            onClick={pick(select, { kind: 'fixture', id: f.id })}
          />
          {slots.filter((s) => s.fixtureId === f.id).map((s) => (
            <SlotContent key={s.id} fixture={f} slot={s} pointer={pointer} />
          ))}
        </NearWallFade>
      ))}
    </>
  );
}

/**
 * Studio light: a soft sky/floor fill instead of a flat ambient, plus a local environment of soft boxes (no HDR file:
 * CSP allows no remote fetch) that gives the gear's metal and glass highlights. Rendered once (frames=1).
 */
const SceneLighting = memo(function SceneLighting() {
  return (
    <>
      <ambientLight intensity={0.35} />
      <hemisphereLight args={["#ffffff", "#a9aca5", 0.75]} />
      <Environment frames={1} resolution={64} environmentIntensity={0.35}>
        <Lightformer form="rect" intensity={2.5} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[6, 3, 6]} scale={[6, 3, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.6} position={[-6, 2, -2]} scale={[4, 3, 1]} target={[0, 0, 0]} />
      </Environment>
    </>
  );
});

/** Postprocessing (ambient occlusion) is a separate ~140 KB chunk: the scene shows first, depth arrives a moment later. */
// Optional: a missing chunk (stale tab after a deploy) must not switch off the whole 3D view.
const SceneEffects = optionalLazy(() => import('./SceneEffects').then((m) => m.SceneEffects), 'SceneEffects');

export function Scene() {
  const select = useGearStore((s) => s.select);
  const building = useGearStore((s) => s.build != null);
  const rig = useRef<CameraRigHandle>(null);
  // The key light turns with the view (CameraRig), so fixtures are lit and shadowed alike in each quarter.
  const lightRig = useRef<Group>(null);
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
        dpr={[1, 2]}
        gl={{ toneMapping: NeutralToneMapping }}
        camera={{ position: DEFAULT_CAMERA.position, zoom: DEFAULT_CAMERA.zoom, near: 0.1, far: 100 }}
        onCreated={() => setLabelsReady(true)}
        onPointerMissed={() => (building ? useGearStore.getState().selectDraftFixture(null) : select(null))}
      >
        <color attach="background" args={[COLORS.bg]} />
        <SceneLighting />
        <group ref={lightRig}>
          <directionalLight
            position={KEY_LIGHT}
            intensity={1.5}
            color="#fffbf6"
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
        </group>
        <group visible={!building}>
          <StaticContactShadows />
        </group>
        <InvalidateOnStore />
        <LabelsReady.Provider value={labelsReady}>
          <World />
        </LabelsReady.Provider>
        <Suspense fallback={null}>
          <SceneEffects />
        </Suspense>
        <CameraRig
          ref={rig}
          onTurn={(angle) => {
            if (lightRig.current) lightRig.current.rotation.y = angle;
          }}
        />
      </Canvas>
      <BuildLibrary />
      <SceneControls rig={rig} />
    </div>
  );
}
