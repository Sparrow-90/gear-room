import { beforeEach, describe, expect, it } from 'vitest';
import { useOnboardingStore } from './useOnboardingStore';

describe('useOnboardingStore', () => {
  beforeEach(() => useOnboardingStore.getState().reset());

  it('openHelp sets helpOpen; closeHelp clears it', () => {
    useOnboardingStore.getState().openHelp();
    expect(useOnboardingStore.getState().helpOpen).toBe(true);
    useOnboardingStore.getState().closeHelp();
    expect(useOnboardingStore.getState().helpOpen).toBe(false);
  });

  it('reset clears helpOpen', () => {
    useOnboardingStore.getState().openHelp();
    useOnboardingStore.getState().reset();
    expect(useOnboardingStore.getState().helpOpen).toBe(false);
  });
});
