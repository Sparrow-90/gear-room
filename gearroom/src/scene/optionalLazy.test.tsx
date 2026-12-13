import { render, screen } from '@testing-library/react'
import { Suspense } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { optionalLazy } from './optionalLazy'

afterEach(() => vi.restoreAllMocks())

describe('optionalLazy', () => {
  it('renders the loaded component', async () => {
    const Effects = optionalLazy(async () => () => <p>efekty</p>, 'SceneEffects')
    render(<Suspense fallback={null}><Effects /></Suspense>)
    expect(await screen.findByText('efekty')).toBeInTheDocument()
  })

  it('a chunk that fails to load (e.g. 404 after a new deploy) renders nothing instead of throwing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const Effects = optionalLazy(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')), 'SceneEffects')
    const { container } = render(
      <Suspense fallback={<p>ładowanie</p>}>
        <p>scena</p>
        <Effects />
      </Suspense>,
    )
    expect(await screen.findByText('scena')).toBeInTheDocument()
    expect(screen.queryByText('ładowanie')).not.toBeInTheDocument()
    expect(container.textContent).toBe('scena')
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('SceneEffects'), expect.any(TypeError))
  })
})
