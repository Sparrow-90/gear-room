import type { ReactNode } from 'react';
import type { Category } from '../../../domain/types';
import { AccessoryModel } from './AccessoryModel';
import { BatteryModel } from './BatteryModel';
import { CameraModel } from './CameraModel';
import { LensModel } from './LensModel';
import { LightModel } from './LightModel';
import { MicModel } from './MicModel';
import { RecorderModel } from './RecorderModel';
import { TripodModel } from './TripodModel';
import { WirelessModel } from './WirelessModel';

/** Sketch (v2) models, one per category. Same origin and bounds as v1 so they can replace it 1:1. */
export const MODELS_V2: Record<Category, () => ReactNode> = {
  camera: CameraModel,
  lens: LensModel,
  microphone: MicModel,
  wireless: WirelessModel,
  light: LightModel,
  tripod: TripodModel,
  battery: BatteryModel,
  recorder: RecorderModel,
  accessory: AccessoryModel,
};
