import { afterEach, describe, expect, it, vi } from 'vitest'
import { captureJoinToken, clearJoinToken, parseJoinInput, readJoinToken } from './joinToken'

afterEach(() => {
  vi.restoreAllMocks()
  sessionStorage.clear()
  history.replaceState(null, '', '/')
})

describe('joinToken', () => {
  it('captureJoinToken zapisuje token i usuwa z URL tylko join', () => {
    history.replaceState(null, '', '/?join=abc&view=list')
    captureJoinToken(new URL(location.href))
    expect(readJoinToken()).toBe('abc')
    expect(location.search).toBe('?view=list')
  })

  it('bez parametru join niczego nie zmienia', () => {
    history.replaceState(null, '', '/?view=list')
    captureJoinToken(new URL(location.href))
    expect(readJoinToken()).toBeNull()
    expect(location.search).toBe('?view=list')
  })

  it('clearJoinToken usuwa token', () => {
    sessionStorage.setItem('gearroom-join-token', 'abc')
    clearJoinToken()
    expect(readJoinToken()).toBeNull()
  })

  it('niedostępny sessionStorage nie rzuca wyjątku', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied') })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('denied') })
    expect(readJoinToken()).toBeNull()
    expect(() => captureJoinToken(new URL('http://x/?join=abc'))).not.toThrow()
    expect(() => clearJoinToken()).not.toThrow()
  })

  it('parseJoinInput przyjmuje sam token albo cały link', () => {
    expect(parseJoinInput('  tok123 ')).toBe('tok123')
    expect(parseJoinInput('http://localhost:5173/?join=tok123')).toBe('tok123')
    expect(parseJoinInput('http://localhost:5173/?a=1&join=tok%20x')).toBe('tok x')
    expect(parseJoinInput('')).toBe('')
  })
})
