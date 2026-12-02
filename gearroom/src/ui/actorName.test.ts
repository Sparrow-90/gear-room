import { describe, expect, it } from 'vitest'
import { actorName } from './actorName'

const data = { users: [{ id: 'u1', name: 'Ala', role: 'member' }] } as never

describe('actorName', () => {
  it('zwraca nazwę członka', () => expect(actorName(data, 'u1')).toBe('Ala'))
  it('nieznany autor to Były członek zespołu', () =>
    expect(actorName(data, 'gone')).toBe('Były członek zespołu'))
})
