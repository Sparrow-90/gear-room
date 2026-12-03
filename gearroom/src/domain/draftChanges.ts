import type { Fixture } from './types';

const FIELDS = ['type', 'label', 'x', 'z', 'rotation'] as const;

/** Number of changed fixtures in a build draft: added + removed + changed (type, label, position or rotation). */
export function draftChangeCount(draft: Fixture[], saved: Fixture[]): number {
  const before = new Map(saved.map((f) => [f.id, f]));
  let changes = 0;
  for (const f of draft) {
    const old = before.get(f.id);
    if (!old || FIELDS.some((k) => f[k] !== old[k])) changes++;
    before.delete(f.id);
  }
  return changes + before.size;
}
