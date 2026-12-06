import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { play } from './play';
import { DURATION } from './tokens';
import './Swap.css';

/**
 * Mockup §3: when `k` changes, the old content does not just vanish. An aria-hidden copy of it blurs out on
 * `--d-status-exit` while the new content sharpens in place (from opacity 0, blur 3px, scale .96 on `--d-status`,
 * 40 ms in). A newer change replaces the copy. Without WAAPI (jsdom) nothing is copied: a plain swap.
 */
export function Swap({ k, children }: { k: string; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  const cur = useRef<HTMLSpanElement>(null);
  const last = useRef<{ k: string; copy: Node | null } | null>(null);

  useLayoutEffect(() => {
    const prev = last.current;
    const el = cur.current;
    if (prev && prev.k !== k && prev.copy && el && box.current && typeof el.animate === 'function') {
      swapIn(box.current, el, prev.copy);
    }
    // Every commit: a data change under the same key (e.g. a translated label) must leave the right copy behind.
    last.current = { k, copy: el ? el.cloneNode(true) : null };
  });

  return (
    <span className="swap" ref={box}>
      <span className="swap__cur" ref={cur}>{children}</span>
    </span>
  );
}

function swapIn(box: HTMLElement, el: HTMLElement, copy: Node) {
  box.querySelectorAll('.swap__ghost').forEach((g) => g.remove());
  el.getAnimations?.().forEach((a) => a.cancel());
  const ghost = document.createElement('span');
  ghost.className = 'swap__ghost';
  ghost.setAttribute('aria-hidden', 'true');
  ghost.append(...copy.childNodes);
  box.append(ghost);
  const out = play(ghost, [{ opacity: 1, filter: 'blur(0)' }, { opacity: 0, filter: 'blur(3px)' }], { duration: DURATION['status-exit'], fill: 'forwards' });
  if (!out) ghost.remove();
  else out.finished.then(() => ghost.remove(), () => ghost.remove());
  play(el, [{ opacity: 0, filter: 'blur(3px)', transform: 'scale(0.96)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }], { duration: DURATION.status, delay: 40 });
}
