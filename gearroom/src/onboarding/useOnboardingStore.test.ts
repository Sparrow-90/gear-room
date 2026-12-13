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

describe('useOnboardingStore dialog', () => {
  beforeEach(() => useOnboardingStore.getState().reset());

  it('startTutorial closes help and opens the cards; reset clears dialog', () => {
    useOnboardingStore.getState().openHelp();
    useOnboardingStore.getState().startTutorial();
    expect(useOnboardingStore.getState().helpOpen).toBe(false);
    expect(useOnboardingStore.getState().dialog).toBe('cards');
    useOnboardingStore.getState().reset();
    expect(useOnboardingStore.getState().dialog).toBeNull();
  });
});
