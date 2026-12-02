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
  useGearStore.setState({ ...useGearStore.getInitialState(), reloadWorkspace })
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

  it('po odmontowaniu nie nasłuchuje', () => {
    const { unmount } = renderHook(() => useRefreshOnFocus())
    unmount()
    setVisibility('visible')
    expect(reloadWorkspace).not.toHaveBeenCalled()
  })
})
