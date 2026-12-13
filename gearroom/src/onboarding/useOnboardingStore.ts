import { create } from 'zustand';
import { fetchWelcomed, markWelcomed } from '../data/welcome';

const welcomedKey = (userId: string, workspaceId: string) => `gearroom.welcomed.${userId}.${workspaceId}`;

/** Monotonic request id: bumped by every loadWelcome and reset, so late answers of older requests are dropped. */
let requestSeq = 0;

interface OnboardingState {
  helpOpen: boolean;
  /** The open onboarding dialog: the welcome screen or the tutorial cards. */
  dialog: 'welcome' | 'cards' | null;
  /** Welcome status of the current membership: not yet known, to be shown, or already seen. */
  welcome: 'unknown' | 'show' | 'seen';
  /** Membership whose welcome is being / was loaded (the sessionStorage key). */
  welcomeFor: { userId: string; workspaceId: string } | null;
  openHelp(): void;
  closeHelp(): void;
  /** Closes Help and opens the tutorial cards; leaves the welcome flag alone. */
  startTutorial(): void;
  loadWelcome(userId: string, workspaceId: string): Promise<void>;
  dismissWelcome(next: 'cards' | null): void;
  /** Closes the tutorial cards (Pomiń / Escape); never touches the welcome flag. */
  closeDialog(): void;
  /** Zakończ on the last card. For now it only closes the dialog (the spotlight follows in Task 8). */
  finishTutorial(): void;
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
  loadWelcome: async (userId, workspaceId) => {
    const seq = ++requestSeq;
    set({ welcomeFor: { userId, workspaceId } });
    let seen = false;
    try {
      seen = sessionStorage.getItem(welcomedKey(userId, workspaceId)) != null;
    } catch {
      // storage unavailable: fall through to the database
    }
    if (seen) {
      set({ welcome: 'seen' });
      return;
    }
    const welcomed = await fetchWelcomed();
    if (seq !== requestSeq) return;
    if (welcomed === false) set({ welcome: 'show', dialog: 'welcome' });
    else set({ welcome: 'seen' });
  },
  dismissWelcome: (next) => {
    ++requestSeq; // a load still in flight must not reopen the dialog
    const who = get().welcomeFor;
    if (who) {
      try {
        sessionStorage.setItem(welcomedKey(who.userId, who.workspaceId), '1');
      } catch {
        // best effort
      }
    }
    void markWelcomed();
    set({ welcome: 'seen', dialog: next });
  },
  closeDialog: () => set({ dialog: null }),
  finishTutorial: () => set({ dialog: null }),
  reset: () => {
    ++requestSeq;
    set({ helpOpen: false, dialog: null, welcome: 'unknown', welcomeFor: null });
  },
}));
