import { useEffect } from 'react'
import { useGearStore } from '../store/useGearStore'

/**
 * Reloads the workspace when the tab becomes visible again. Skipped while a build draft has unsaved changes, while the
 * data is not `ready` (first load in flight or the error screen with its own retry) and while the previous refresh
 * from this hook is still running.
 */
export function useRefreshOnFocus(enabled = true): void {
  useEffect(() => {
    if (!enabled) return
    let inFlight = false
    const onChange = () => {
      if (document.visibilityState !== 'visible' || inFlight) return
      const { build, dataStatus, reloadWorkspace } = useGearStore.getState()
      if (build?.dirty || dataStatus !== 'ready') return
      inFlight = true
      void reloadWorkspace().finally(() => { inFlight = false })
    }
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [enabled])
}
