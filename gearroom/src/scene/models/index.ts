import type { ReactNode } from 'react';
import type { Category } from '../../domain/types';
import { AccessoryModel } from './AccessoryModel';
import { BatteryModel } from './BatteryModel';
import { CameraModel } from './CameraModel';
import { HeadphonesModel } from './HeadphonesModel';
import { LensModel } from './LensModel';
import { LightModel } from './LightModel';
import { MicModel } from './MicModel';
import { RecorderModel } from './RecorderModel';
import { TripodModel } from './TripodModel';
import { WirelessModel } from './WirelessModel';
import { MODEL_BOUNDS } from '../layout';

/** Scene models, one per category. Origin at the bottom, on the slot centre; sizes are checked against MODEL_BOUNDS. */
export const MODELS: Record<Category, () => ReactNode> = {
  camera: CameraModel,
  lens: LensModel,
  microphone: MicModel,
  wireless: WirelessModel,
  headphones: HeadphonesModel,
  light: LightModel,
  tripod: TripodModel,
  battery: BatteryModel,
  recorder: RecorderModel,
  accessory: AccessoryModel,
};

/** MODELS indexed by a plain string: unknown categories (e.g. a newer one from an older bundle) give undefined. */
export const MODELS_BY_NAME: Readonly<Record<string, (() => ReactNode) | undefined>> = MODELS;

/** Model for a category string; unknown ones fall back to the accessory model. */
export function modelFor(category: string): () => ReactNode {
  return MODELS_BY_NAME[category] ?? MODELS.accessory;
}

/** Bounds for a category string; unknown ones fall back to the accessory bounds. */
export function boundsFor(category: string): readonly [number, number, number] {
  return (MODEL_BOUNDS as Record<string, readonly [number, number, number] | undefined>)[category] ?? MODEL_BOUNDS.accessory;
}
