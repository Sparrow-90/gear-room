import { lazy, type ComponentType } from 'react'

const Nothing = () => null

/**
 * `React.lazy` for an optional extra (e.g. post-processing effects): if its chunk cannot be loaded, it renders
 * nothing instead of throwing. Chunk names carry a content hash, so a tab opened before a deploy asks for a file the
 * new deploy no longer serves (404); a plain `lazy` would then throw into SceneErrorBoundary and switch off 3D.
 */
export function optionalLazy<P extends object>(load: () => Promise<ComponentType<P>>, name: string) {
  return lazy(() =>
    load().then(
      (component) => ({ default: component }),
      (error: unknown) => {
        console.warn(`${name}: chunk failed to load, continuing without it.`, error)
        return { default: Nothing as ComponentType<P> }
      },
    ),
  )
}
