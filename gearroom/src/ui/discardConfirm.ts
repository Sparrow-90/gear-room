import { createContext } from 'react';

/**
 * Asks before an action would discard an unsaved build draft, then calls `proceed` once confirmed.
 * AppShell provides the „NIEZAPISANE ZMIANY” confirm; without a provider the action runs at once.
 */
export type ConfirmDiscard = (proceed: () => void) => void;

export const ConfirmDiscardContext = createContext<ConfirmDiscard>((proceed) => proceed());
