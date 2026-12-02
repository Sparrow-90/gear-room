import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useGearStore } from '../store/useGearStore'
import { useRefreshOnFocus } from './useRefreshOnFocus'

const reloadWorkspace = vi.fn(async () => true)

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  reloadWorkspace.mockClear()
  useGearStore.setState({ ...useGearStore.getInitialState(), dataStatus: 'ready', reloadWorkspace })
})
afterEach(() => setVisibility('visible'))

describe('useRefreshOnFocus', () => {
  it('visible wywołuje reloadWorkspace', () => {
    renderHook(() => useRefreshOnFocus())
    reloadWorkspace.mockClear()
    setVisibility('hidden')
    expect(reloadWorkspace).not.toHaveBeenCalled()
    setVisibility('visible')
    expect(reloadWorkspace).toHaveBeenCalledTimes(1)
  })

  it('nie wczytuje w trybie budowy z niezapisanymi zmianami', () => {
    useGearStore.setState({ build: { dirty: true } as never })
    renderHook(() => useRefreshOnFocus())
    setVisibility('visible')
    expect(reloadWorkspace).not.toHaveBeenCalled()
  })

  it.each(['loading', 'error', 'idle'] as const)('nie wczytuje, gdy dataStatus = %s (wczytywanie w toku lub ekran błędu)', (dataStatus) => {
    useGearStore.setState({ dataStatus })
    renderHook(() => useRefreshOnFocus())
    setVisibility('visible')
    expect(reloadWorkspace).not.toHaveBeenCalled()
  })

  it('nie wczytuje, gdy poprzednie odświeżenie jeszcze trwa', async () => {
    let resolve!: (ok: boolean) => void
    reloadWorkspace.mockImplementationOnce(() => new Promise<boolean>((r) => { resolve = r }))
    renderHook(() => useRefreshOnFocus())
    setVisibility('hidden')
    setVisibility('visible')
    setVisibility('hidden')
    setVisibility('visible')
    expect(reloadWorkspace).toHaveBeenCalledTimes(1)
    resolve(true)
    await Promise.resolve()
    await Promise.resolve()
    setVisibility('hidden')
    setVisibility('visible')
    expect(reloadWorkspace).toHaveBeenCalledTimes(2)
  })

  it('po odmontowaniu nie nasłuchuje', () => {
    const { unmount } = renderHook(() => useRefreshOnFocus())
    unmount()
    setVisibility('visible')
    expect(reloadWorkspace).not.toHaveBeenCalled()
  })
})
