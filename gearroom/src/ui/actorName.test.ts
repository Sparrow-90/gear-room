import { describe, expect, it } from 'vitest'
import { actorName, DELETED_USER } from './actorName'

const data = { users: [{ id: 'u1', name: 'Ala', role: 'member' }] } as never

describe('actorName', () => {
  it('zwraca nazwę członka', () => expect(actorName(data, 'u1')).toBe('Ala'))
  it('nieznany autor to Były uczestnik zespołu', () =>
    expect(actorName(data, 'gone')).toBe('Były uczestnik zespołu'))
  it('null (konto usunięte) to Usunięty użytkownik', () => {
    expect(DELETED_USER).toBe('Usunięty użytkownik')
    expect(actorName(data, null)).toBe('Usunięty użytkownik')
  })
})
