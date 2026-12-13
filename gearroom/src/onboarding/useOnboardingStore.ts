import { create } from 'zustand';

interface OnboardingState {
  helpOpen: boolean;
  openHelp(): void;
  closeHelp(): void;
  reset(): void;
}

export const useOnboardingStore = create<OnboardingState>()((set) => ({
  helpOpen: false,
  openHelp: () => set({ helpOpen: true }),
  closeHelp: () => set({ helpOpen: false }),
  reset: () => set({ helpOpen: false }),
}));
