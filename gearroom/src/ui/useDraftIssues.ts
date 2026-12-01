import { useMemo } from 'react';
import { validateLayout, type LayoutIssue } from '../domain/layout';

import { useGearStore } from '../store/useGearStore';

const NONE: LayoutIssue[] = [];

/**
 * Layout problems of the build draft (empty outside build mode). Computed in a memo: a store selector
 * returning a fresh array would loop zustand's useSyncExternalStore.
 */
export function useDraftIssues(): LayoutIssue[] {
  const build = useGearStore((s) => s.build);
  const data = useGearStore((s) => s.data);
  const draft = build?.draft;
  return useMemo(() => (draft ? validateLayout(draft, data) : NONE), [draft, data]);
}
