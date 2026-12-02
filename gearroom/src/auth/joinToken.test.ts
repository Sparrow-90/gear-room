import { afterEach, describe, expect, it, vi } from 'vitest'
import { captureJoinToken, clearJoinToken, parseJoinInput, readJoinToken } from './joinToken'

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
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
    localStorage.setItem('gearroom-join-token', JSON.stringify({ token: 'abc', savedAt: Date.now() }))
    clearJoinToken()
    expect(readJoinToken()).toBeNull()
  })

  it('niedostępny localStorage nie rzuca wyjątku', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied') })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('denied') })
    expect(readJoinToken()).toBeNull()
    expect(() => captureJoinToken(new URL('http://x/?join=abc'))).not.toThrow()
    expect(() => clearJoinToken()).not.toThrow()
  })

  it('token starszy niż 24 h wygasa i jest usuwany', () => {
    localStorage.setItem('gearroom-join-token', JSON.stringify({ token: 'old', savedAt: Date.now() - 25 * 3600_000 }))
    expect(readJoinToken()).toBeNull()
    expect(localStorage.getItem('gearroom-join-token')).toBeNull()
  })

  it('uszkodzona wartość daje null i jest usuwana', () => {
    for (const bad of ['abc', '{"token":1}', 'null']) {
      localStorage.setItem('gearroom-join-token', bad)
      expect(readJoinToken()).toBeNull()
      expect(localStorage.getItem('gearroom-join-token')).toBeNull()
    }
  })

  it('parseJoinInput przyjmuje sam token albo cały link', () => {
    expect(parseJoinInput('  tok123 ')).toBe('tok123')
    expect(parseJoinInput('http://localhost:5173/?join=tok123')).toBe('tok123')
    expect(parseJoinInput('http://localhost:5173/?a=1&join=tok%20x')).toBe('tok x')
    expect(parseJoinInput('')).toBe('')
  })
})
