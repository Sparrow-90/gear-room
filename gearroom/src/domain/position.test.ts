import { describe, expect, it } from 'vitest'
import { POSITION_MAX, normalizePosition, positionLength } from './position'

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
