import type { GearState } from '../domain/types'

export const FORMER_MEMBER = 'Były uczestnik zespołu'
export const DELETED_USER = 'Usunięty użytkownik'

/**
 * Display name of a person referenced by an event/loan/issue. `null` means the person deleted their account
 * (FK set null); an unknown id (e.g. a removed member) gets a neutral label.
 */
export function actorName(data: Pick<GearState, 'users'>, actorId: string | null | undefined): string {
  if (actorId == null) return DELETED_USER
  return data.users.find((u) => u.id === actorId)?.name ?? FORMER_MEMBER
}
