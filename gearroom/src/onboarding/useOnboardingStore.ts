import { create } from 'zustand';
import { fetchWelcomed, markWelcomed } from '../data/welcome';

const welcomedKey = (workspaceId: string) => `gearroom.welcomed.${workspaceId}`;

interface OnboardingState {
  helpOpen: boolean;
  /** The open onboarding dialog: the welcome screen or the tutorial cards. */
  dialog: 'welcome' | 'cards' | null;
  /** Welcome status of the current membership: not yet known, to be shown, or already seen. */
  welcome: 'unknown' | 'show' | 'seen';
  /** Workspace whose welcome is being / was loaded; guards against stale async results. */
  welcomeFor: string | null;
  openHelp(): void;
  closeHelp(): void;
  /** Closes Help and opens the tutorial cards; leaves the welcome flag alone. */
  startTutorial(): void;
  loadWelcome(workspaceId: string): Promise<void>;
  dismissWelcome(next: 'cards' | null): void;
  reset(): void;
}

export const useOnboardingStore = create<OnboardingState>()((set, get) => ({
  helpOpen: false,
  dialog: null,
  welcome: 'unknown',
  welcomeFor: null,
  openHelp: () => set({ helpOpen: true }),
  closeHelp: () => set({ helpOpen: false }),
  startTutorial: () => set({ helpOpen: false, dialog: 'cards' }),
  loadWelcome: async (workspaceId) => {
    set({ welcomeFor: workspaceId });
    let seen = false;
    try {
      seen = sessionStorage.getItem(welcomedKey(workspaceId)) != null;
    } catch {
      // storage unavailable: fall through to the database
    }
    if (seen) {
      set({ welcome: 'seen' });
      return;
    }
    const welcomed = await fetchWelcomed();
    if (get().welcomeFor !== workspaceId) return;
    if (welcomed === false) set({ welcome: 'show', dialog: 'welcome' });
    else set({ welcome: 'seen' });
  },
  dismissWelcome: (next) => {
    const workspaceId = get().welcomeFor;
    if (workspaceId) {
      try {
        sessionStorage.setItem(welcomedKey(workspaceId), '1');
      } catch {
        // best effort
      }
    }
    void markWelcomed();
    set({ welcome: 'seen', dialog: next });
  },
  reset: () => set({ helpOpen: false, dialog: null, welcome: 'unknown', welcomeFor: null }),
}));
