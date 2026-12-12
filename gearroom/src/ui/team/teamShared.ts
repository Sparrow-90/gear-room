import type { Role } from '../../domain/types';
import { errorMessage, useGearStore, type StoreError } from '../../store/useGearStore';

export const ROLE_LABEL: Record<Role, string> = { admin: 'admin', member: 'uczestnik' };
export const REMOVE = 'Usuń z zespołu';
export const BAD_EMAIL = 'Podaj poprawny adres e-mail.';

export const invitationText = (org: string, email: string) =>
  `Zapraszam Cię do ${org} w Gear Room. Załóż konto lub zaloguj się adresem ${email} na ${location.origin} — zaproszenie pojawi się od razu po zalogowaniu.`;

/**
 * The error of the action that just failed, moved from the store into the team card: the store's `lastError` would
 * otherwise also show up on a selected AssetCard. `NOT_MEMBER` stays, AuthGate acts on it.
 */
export function takeError(): StoreError | null {
  const code = useGearStore.getState().lastError;
  if (code && code !== 'NOT_MEMBER') useGearStore.getState().clearError();
  return code;
}
export const textOf = (code: StoreError | null) => errorMessage[code ?? 'NETWORK'];
