import { create } from 'zustand';

interface OnboardingState {
  helpOpen: boolean;
  /** The open onboarding dialog: the welcome screen or the tutorial cards. */
  dialog: 'welcome' | 'cards' | null;
  openHelp(): void;
  closeHelp(): void;
  /** Closes Help and opens the tutorial cards; leaves the welcome flag alone. */
  startTutorial(): void;
  reset(): void;
}

export const useOnboardingStore = create<OnboardingState>()((set) => ({
  helpOpen: false,
  dialog: null,
  openHelp: () => set({ helpOpen: true }),
  closeHelp: () => set({ helpOpen: false }),
  startTutorial: () => set({ helpOpen: false, dialog: 'cards' }),
  reset: () => set({ helpOpen: false, dialog: null }),
}));
