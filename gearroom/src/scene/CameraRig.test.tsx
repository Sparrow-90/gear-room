import { render } from '@testing-library/react';
import { OrthographicCamera } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { CameraRig } from './CameraRig';

vi.mock('@react-three/drei', () => ({ OrbitControls: () => null }));
vi.mock('@react-three/fiber', () => ({
  useFrame: () => {},
  useThree: (select: (s: unknown) => unknown) =>
    select({ get: () => ({ camera: new OrthographicCamera(), invalidate: () => {} }) }),
}));

describe('CameraRig', () => {
  beforeEach(() => useGearStore.setState({ viewQuarter: 2 }));

  it('starts at quarter 0 so the walls agree with the freshly created camera', () => {
    render(<CameraRig />);
    expect(useGearStore.getState().viewQuarter).toBe(0);
  });
});
