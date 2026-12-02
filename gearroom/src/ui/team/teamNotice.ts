import { create } from 'zustand';

/**
 * Messages and focus requests that must outlive a card: a removal or a MEMBER_GONE reload prunes the selection (and
 * unmounts the card) before the action resolves. TeamView shows `notice` above the list and focuses its heading
 * whenever `focusNonce` changes.
 */
interface TeamNotice {
  notice: string | null;
  focusNonce: number;
  /** Shows `text` above the list and moves focus to the list's heading. */
  show(text: string): void;
  /** Moves focus to the list's heading (the focused control went away with the card). */
  focusList(): void;
  clear(): void;
}

export const useTeamNotice = create<TeamNotice>()((set) => ({
  notice: null,
  focusNonce: 0,
  show: (notice) => set((s) => ({ notice, focusNonce: s.focusNonce + 1 })),
  focusList: () => set((s) => ({ focusNonce: s.focusNonce + 1 })),
  clear: () => set({ notice: null }),
}));
