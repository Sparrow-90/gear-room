import type { View } from '../../store/useGearStore';

/**
 * "This view switch was a pointer click on a tab": the only switch that moves (TopBar's indicator, AppShell's content
 * fade). Keyboard (Enter/Space, arrows), a confirm-then-proceed and programmatic switches stay instant.
 * TopBar marks it right before `setView`; AppShell, whose layout effect runs after TopBar's in the same commit, clears it.
 */
let pending: View | null = null;

export const markViewMotion = (v: View) => {
  pending = v;
};
export const isViewMotion = (v: View) => pending === v;
export const clearViewMotion = () => {
  pending = null;
};
