import { act, render } from '@testing-library/react';
import { useImperativeHandle, type Ref } from 'react';
import { Group, OrthographicCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { resetInputModality } from '../ui/motion/inputModality';
import { DURATION } from '../ui/motion/tokens';
import { CameraRig } from './CameraRig';
import { DEFAULT_CAMERA } from './layout';

/** Fake OrbitControls: what the rig reads and writes. */
const controls = {
  target: new Vector3(),
  minAzimuthAngle: 0,
  maxAzimuthAngle: 0,
  update: vi.fn(),
};
const camera = new OrthographicCamera();
const invalidate = vi.fn();
let frame: ((state: unknown) => void) | null = null;
let now = 0;

vi.mock('@react-three/drei', () => ({
  OrbitControls: ({ ref, minAzimuthAngle, maxAzimuthAngle }: { ref: Ref<unknown>; minAzimuthAngle: number; maxAzimuthAngle: number }) => {
    // Props apply like R3F would (on every render), so a render can't sneak limits in mid-turn.
    controls.minAzimuthAngle = minAzimuthAngle;
    controls.maxAzimuthAngle = maxAzimuthAngle;
    useImperativeHandle(ref, () => controls, []);
    return null;
  },
}));
vi.mock('@react-three/fiber', () => ({
  useFrame: (cb: (state: unknown) => void) => { frame = cb; },
  useThree: (select: (s: unknown) => unknown) =>
    select({ get: () => ({ camera, invalidate, gl: { domElement: document.createElement('canvas') } }) }),
}));

const runFrame = (at: number) => {
  now = at;
  frame?.({ camera, invalidate });
};
const azimuth = () => {
  const o = camera.position.clone().sub(controls.target);
  return Math.atan2(o.x, o.z);
};
const Q = Math.PI / 2;
const BASE = Math.PI / 4;

describe('CameraRig', () => {
  beforeEach(() => {
    useGearStore.setState({ viewQuarter: 2, shownQuarter: 2, view: 'explore' });
    controls.target.set(...DEFAULT_CAMERA.target);
    camera.position.set(...DEFAULT_CAMERA.position);
    invalidate.mockClear();
    now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    resetInputModality();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('starts at quarter 0 so the walls agree with the freshly created camera', () => {
    render(<CameraRig />);
    expect(useGearStore.getState().viewQuarter).toBe(0);
    expect(useGearStore.getState().shownQuarter).toBe(0);
    expect(controls.minAzimuthAngle).toBeCloseTo(BASE - Q / 2);
    expect(controls.maxAzimuthAngle).toBeCloseTo(BASE + Q / 2);
  });

  it('turns smoothly over --d-rotate: limits lifted mid-turn, walls switch half way, then idle', () => {
    const light = { current: new Group() };
    render(<CameraRig onTurn={(a) => { light.current.rotation.y = a; }} />);
    const notified = vi.fn();
    const unsubscribe = useGearStore.subscribe(notified);
    act(() => useGearStore.getState().setViewQuarter(1));
    expect(controls.minAzimuthAngle).toBe(-Infinity);
    expect(controls.maxAzimuthAngle).toBe(Infinity);
    expect(invalidate).toHaveBeenCalled();
    expect(azimuth()).toBeCloseTo(BASE); // nothing moved yet

    act(() => runFrame(1000 + DURATION.rotate * 0.25));
    const quarterWay = azimuth() - BASE;
    expect(quarterWay).toBeGreaterThan(0);
    expect(quarterWay).toBeLessThan(Q / 2);
    expect(useGearStore.getState().shownQuarter).toBe(0);
    expect(controls.minAzimuthAngle).toBe(-Infinity); // a render mid-turn doesn't bring the limits back

    act(() => runFrame(1000 + DURATION.rotate * 0.75));
    expect(azimuth() - BASE).toBeGreaterThan(Q / 2);
    expect(useGearStore.getState().shownQuarter).toBe(1);
    expect(light.current.rotation.y).toBeCloseTo(azimuth() - BASE);

    invalidate.mockClear();
    act(() => runFrame(1000 + DURATION.rotate));
    expect(azimuth()).toBeCloseTo(BASE + Q);
    expect(controls.minAzimuthAngle).toBeCloseTo(BASE + Q / 2);
    expect(controls.maxAzimuthAngle).toBeCloseTo(BASE + Q * 1.5);
    expect(light.current.rotation.y).toBeCloseTo(Q);
    // Landed: the target turned about the room centre (default target (-1, y, -2.75) → (-2.75, y, 1)).
    expect(controls.target.x).toBeCloseTo(-2.75);
    expect(controls.target.z).toBeCloseTo(1);

    // The canvas goes idle: a later frame neither moves nor asks for another.
    const calls = invalidate.mock.calls.length;
    act(() => runFrame(1000 + DURATION.rotate * 2));
    expect(invalidate.mock.calls.length).toBe(calls);
    expect(azimuth()).toBeCloseTo(BASE + Q);
    // Store listeners (and the persist write) run for the quarter change and the half-way switch, not per frame.
    unsubscribe();
    expect(notified).toHaveBeenCalledTimes(2);
  });

  it('walls switch by the real camera azimuth: a view orbited +40° within its quarter switches early in a ⟳ turn', () => {
    let turned = 0;
    render(<CameraRig onTurn={(a) => { turned = a; }} />);
    // The user's free orbit: +40° about the target (within the ±45° of quarter 0).
    const off = camera.position.clone().sub(controls.target).applyAxisAngle(new Vector3(0, 1, 0), (40 * Math.PI) / 180);
    camera.position.copy(controls.target).add(off);
    act(() => useGearStore.getState().setViewQuarter(1));
    let checked = false;
    for (let f = 0.05; f < 1 && !checked; f += 0.05) {
      act(() => runFrame(1000 + DURATION.rotate * f));
      const deg = (turned * 180) / Math.PI;
      // Camera azimuth is 45° + 40° + turn: past 90° (half way to quarter 1's 135°) after just 5° of turning.
      if (deg > 10 && deg < 40) {
        expect(useGearStore.getState().shownQuarter).toBe(1);
        checked = true;
      }
    }
    expect(checked).toBe(true);
    act(() => runFrame(1000 + DURATION.rotate));
    expect(useGearStore.getState().shownQuarter).toBe(1);
  });

  it('a keyboard press on ⟲/⟳ turns at once (keyboard actions are instant)', () => {
    render(<CameraRig />);
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      useGearStore.getState().setViewQuarter(1);
    });
    expect(azimuth()).toBeCloseTo(BASE + Q);
    expect(useGearStore.getState().shownQuarter).toBe(1);
    expect(controls.minAzimuthAngle).toBeCloseTo(BASE + Q / 2);
  });

  it('a click mid-turn extends the turn from the current angle (two ⟳ = 180°)', () => {
    render(<CameraRig />);
    act(() => useGearStore.getState().setViewQuarter(1));
    act(() => runFrame(1000 + DURATION.rotate / 2));
    const mid = azimuth();
    act(() => useGearStore.getState().setViewQuarter(2));
    now = 1000 + DURATION.rotate / 2;
    act(() => runFrame(now));
    expect(azimuth()).toBeCloseTo(mid); // no jump
    act(() => runFrame(now + DURATION.rotate));
    expect(Math.cos(azimuth() - (BASE + 2 * Q))).toBeCloseTo(1);
    expect(useGearStore.getState().shownQuarter).toBe(2);
  });

  it('reduced motion: no turning frames, the view jumps (fade where the browser animates)', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }));
    render(<CameraRig />);
    act(() => useGearStore.getState().setViewQuarter(3));
    expect(Math.cos(azimuth() - (BASE - Q))).toBeCloseTo(1);
    expect(useGearStore.getState().shownQuarter).toBe(3);
    expect(controls.minAzimuthAngle).toBeCloseTo(BASE + Q * 2.5);
  });

  it('a hidden scene (another tab) turns at once', () => {
    render(<CameraRig />);
    act(() => useGearStore.setState({ view: 'list' }));
    act(() => useGearStore.getState().setViewQuarter(1));
    expect(azimuth()).toBeCloseTo(BASE + Q);
    expect(useGearStore.getState().shownQuarter).toBe(1);
  });

  it('resetView mid-turn drops the turn and restores quarter 0', () => {
    const rig = { current: null as null | { resetView(): void } };
    render(<CameraRig ref={(r) => { rig.current = r; }} />);
    act(() => useGearStore.getState().setViewQuarter(1));
    act(() => runFrame(1000 + DURATION.rotate / 2));
    act(() => useGearStore.getState().setViewQuarter(0));
    act(() => rig.current?.resetView());
    act(() => runFrame(1000 + DURATION.rotate * 3));
    expect(camera.position.toArray()).toEqual(DEFAULT_CAMERA.position);
    expect(useGearStore.getState().shownQuarter).toBe(0);
    expect(controls.minAzimuthAngle).toBeCloseTo(BASE - Q / 2);
  });
});
