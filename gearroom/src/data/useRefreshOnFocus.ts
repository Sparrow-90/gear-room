import { useEffect } from 'react'
import { useGearStore } from '../store/useGearStore'

/** Reloads the workspace when the tab becomes visible again, unless a build draft has unsaved changes. */
export function useRefreshOnFocus(enabled = true): void {
  useEffect(() => {
    if (!enabled) return
    const onChange = () => {
      if (document.visibilityState !== 'visible') return
      const { build, reloadWorkspace } = useGearStore.getState()
      if (build?.dirty) return
      void reloadWorkspace()
    }
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [enabled])
}
