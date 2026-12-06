import { play } from './play';
import { DURATION } from './tokens';

/** Rows after this many share the last delay, so a long list does not trickle in. */
const MAX_STAGGERED = 8;

/**
 * Side panel reveal (mockup 2c): the part holding the first heading uncovers from the left (clip-path, opacity
 * .4 → 1); the other parts (list rows one by one) rise 6 px and fade in, 40 + i·30 ms apart, all on `--d-panel`.
 * `root` wraps the panel body; returns the animations so a newer selection can cancel them.
 */
export function revealContent(root: Element): Animation[] {
  const body = root.firstElementChild;
  if (!body) return [];
  const heading = body.querySelector('h1, h2, h3');
  const children = [...body.children];
  const titlePart = heading ? children.find((c) => c === heading || c.contains(heading)) : undefined;
  const parts = children.length === 0
    ? [body]
    : children.filter((c) => c !== titlePart).flatMap((c) => (c.matches('ul, ol') && c.children.length ? [...c.children] : [c]));

  const anims: (Animation | null)[] = [];
  if (titlePart) {
    anims.push(play(titlePart, [{ clipPath: 'inset(0 100% 0 0)', opacity: 0.4 }, { clipPath: 'inset(0 0% 0 0)', opacity: 1 }], { duration: DURATION.panel }));
  }
  parts.forEach((p, i) => {
    anims.push(play(p, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], {
      duration: DURATION.panel,
      delay: 40 + Math.min(i, MAX_STAGGERED) * 30,
    }));
  });
  return anims.filter((a): a is Animation => a !== null);
}
