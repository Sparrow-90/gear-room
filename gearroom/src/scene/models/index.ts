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
