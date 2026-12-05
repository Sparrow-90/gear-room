import type { ReactNode } from 'react';
import type { Category, Mount } from '../../domain/types';
import { AccessoryModel } from './AccessoryModel';
import { BatteryModel } from './BatteryModel';
import { CameraModel } from './CameraModel';
import { CableHangingModel, CableModel } from './CableModel';
import { HeadphonesHangingModel, HeadphonesModel } from './HeadphonesModel';
import { LensModel } from './LensModel';
import { LightModel } from './LightModel';
import { LightStandModel } from './LightStandModel';
import { MicModel } from './MicModel';
import { RecorderModel } from './RecorderModel';
import { TripodModel } from './TripodModel';
import { WirelessModel } from './WirelessModel';
import { HANGING_BOUNDS, MODEL_BOUNDS } from '../layout';

type Model = () => ReactNode;

/**
 * Models for gear resting on a board (`shelf` mount), one per category that may stand on a shelf. Origin at the bottom,
 * on the slot centre; sizes are checked against MODEL_BOUNDS. The light stand has no shelf model (it only hangs).
 */
export const MODELS = {
  camera: CameraModel,
  lens: LensModel,
  microphone: MicModel,
  wireless: WirelessModel,
  headphones: HeadphonesModel,
  light: LightModel,
  tripod: TripodModel,
  battery: BatteryModel,
  recorder: RecorderModel,
  cable: CableModel,
  accessory: AccessoryModel,
} satisfies Partial<Record<Category, Model>>;

/**
 * Models per kind of slot. Hook (hanger) and peg (pegboard) models hang: origin at the suspension point, the model
 * extends down (see HANGING_BOUNDS). A category with no model for a mount falls back to its shelf model, then to the
 * accessory model (`modelFor`).
 */
export const MODELS_BY_MOUNT = {
  shelf: MODELS,
  hook: { light_stand: LightStandModel },
  peg: { headphones: HeadphonesHangingModel, cable: CableHangingModel },
  // Stand models (tripods in the box) come with P3d; until then they fall back to the shelf model.
  stand: {},
} satisfies Record<Mount, Partial<Record<Category, Model>>>;

/**
 * The model maps indexed by plain strings: unknown categories (e.g. a newer one from an older bundle) give undefined.
 * Components look up `MODELS_BY_NAME[mount][category] ?? MODELS_BY_NAME.shelf[category] ?? MODELS.accessory` inline
 * (calling a function that returns a component during render trips the static-components lint rule).
 */
export const MODELS_BY_NAME: Readonly<Record<Mount, Readonly<Record<string, Model | undefined>>>> = MODELS_BY_MOUNT;

/** Model drawn for a category on a slot of the given mount: the mount's model, else the shelf model, else the accessory. */
export function modelFor(category: string, mount: Mount): Model {
  return MODELS_BY_NAME[mount][category] ?? MODELS_BY_NAME.shelf[category] ?? MODELS.accessory;
}

/** Whether the model drawn for this category and mount hangs down from its origin (a hook or peg model, not a fallback). */
export function hangsDown(category: string, mount: Mount): boolean {
  return mount !== 'shelf' && mount !== 'stand' && MODELS_BY_NAME[mount][category] !== undefined;
}

type Bounds = readonly [number, number, number];

/**
 * Bounds of the model drawn for a category on a slot of the given mount: the hanging bounds when that model hangs
 * (`hangsDown`), else the shelf bounds; unknown categories fall back to the accessory bounds.
 */
export function boundsFor(category: string, mount: Mount = 'shelf'): Bounds {
  if (mount !== 'shelf' && mount !== 'stand' && hangsDown(category, mount)) {
    const hanging = (HANGING_BOUNDS[mount] as Record<string, Bounds | undefined>)[category];
    if (hanging) return hanging;
  }
  return (MODEL_BOUNDS as Record<string, Bounds | undefined>)[category] ?? MODEL_BOUNDS.accessory;
}
