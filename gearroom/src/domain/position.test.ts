import { describe, expect, it } from 'vitest'
import { POSITION_MAX, normalizePosition, positionLength, positionSuggestions } from './position'

describe('position', () => {
  it('trims ASCII whitespace and maps blank to null', () => {
    expect(normalizePosition('  Operator \t')).toBe('Operator')
    expect(normalizePosition('   ')).toBeNull()
    expect(normalizePosition('\n')).toBeNull()
    expect(normalizePosition(null)).toBeNull()
    expect(normalizePosition(undefined)).toBeNull()
  })
  it('counts code points, not UTF-16 units', () => {
    expect(POSITION_MAX).toBe(40)
    expect(positionLength('żółć')).toBe(4)
    expect(positionLength('😀'.repeat(40))).toBe(40)
    expect(positionLength('😀'.repeat(41))).toBe(41)
  })
})

describe('positionSuggestions', () => {
  const u = (id: string, position?: string) => ({ id, name: id, role: 'member' as const, position })
  it('other members only, non-empty, case-insensitive dedupe, sorted, without the own value', () => {
    const users = [u('me', 'Reżyser'), u('a', 'Operator'), u('b', 'operator'), u('c', 'Dźwiękowiec'), u('d'), u('e', 'reżyser'), u('f', 'Asystent')]
    expect(positionSuggestions(users, 'me')).toEqual(['Asystent', 'Dźwiękowiec', 'Operator'])
  })
  it('without an own position nothing is excluded but the own entry', () => {
    expect(positionSuggestions([u('me'), u('a', 'Ekipa')], 'me')).toEqual(['Ekipa'])
    expect(positionSuggestions([u('me', 'Ekipa')], 'me')).toEqual([])
  })
})
