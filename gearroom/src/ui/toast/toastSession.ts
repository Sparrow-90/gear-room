import { useGearStore, type GearStore } from '../../store/useGearStore';
import { resetToasts } from './toastStore';

/**
 * A new session (sign-in/out, another workspace or user) starts without the previous one's toasts, and `toastScope`
 * callers from the old one go quiet (the reset bumps its epoch). Kept apart from toastStore so that module stays free
 * of the data store (the test setup imports it before any test file's mocks). Imported once by the app shell.
 */
const sessionKey = (s: Pick<GearStore, 'mode' | 'workspaceId' | 'currentUserId'>) => `${s.mode}|${s.workspaceId ?? ''}|${s.currentUserId}`;

useGearStore.subscribe((s, prev) => {
  if (sessionKey(s) !== sessionKey(prev)) resetToasts();
});
