import type { GearState } from '../domain/types'

export const FORMER_MEMBER = 'Były członek zespołu'

/** Display name of an event author; unknown ids (e.g. a removed member) get a neutral label. */
export function actorName(data: Pick<GearState, 'users'>, actorId: string): string {
  return data.users.find((u) => u.id === actorId)?.name ?? FORMER_MEMBER
}
