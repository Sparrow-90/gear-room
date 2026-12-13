import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { play } from '../ui/motion/play';
import { DURATION } from '../ui/motion/tokens';
import '../ui/shared.css';
import type { SpotlightTarget } from './pickSpotlight';
import { useOnboardingStore } from './useOnboardingStore';
import './Spotlight.css';

const SELECTOR: Record<SpotlightTarget, string> = {
  build: '[data-tour="build"]',
  list: '.topbar__tab[data-view="list"]',
};
const TEXT: Record<SpotlightTarget, string> = {
  build: 'Zacznij od ułożenia półek jak w Twoim magazynie.',
  list: 'Tu znajdziesz cały sprzęt. Kliknij wiersz, żeby go pobrać.',
};
const PAD = 4;
const TIP_W = 260;
const TIP_H = 150; // room reserved for the tooltip when deciding between below and above
const GAP = 12;

/** „Zacznij tutaj”: accent ring around a real control, the rest dimmed, with a small tooltip. Clicks pass through. */
export function Spotlight() {
  const target = useOnboardingStore((s) => s.spotlight);
  return target ? <ActiveSpotlight target={target} /> : null;
}

function ActiveSpotlight({ target }: { target: SpotlightTarget }) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => useOnboardingStore.getState().closeSpotlight(), []);

  const measure = useCallback(() => {
    const el = document.querySelector(SELECTOR[target]);
    if (!el) {
      close();
      return;
    }
    setRect(el.getBoundingClientRect());
  }, [target, close]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const el = document.querySelector(SELECTOR[target]);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    // Capture phase, no preventDefault: the target still receives the click and does its normal job.
    const onClick = (e: MouseEvent) => {
      if (el && e.target instanceof Node && el.contains(e.target)) close();
    };
    const mo = new MutationObserver(measure);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick, true);
    return () => {
      mo.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick, true);
    };
  }, [target, close, measure]);

  const shown = rect != null;
  useEffect(() => {
    if (!shown) return;
    okRef.current?.focus({ preventScroll: true });
    const a = tipRef.current && play(tipRef.current, [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: DURATION.fade });
    return () => a?.cancel();
  }, [shown]);

  if (!rect) return null;
  const ring = { left: rect.left - PAD, top: rect.top - PAD, width: rect.width + 2 * PAD, height: rect.height + 2 * PAD };
  const below = ring.top + ring.height + GAP + TIP_H <= window.innerHeight || ring.top - GAP - TIP_H < 0;
  const vw = window.innerWidth;
  const tipLeft = Math.max(8, Math.min(rect.left + rect.width / 2 - TIP_W / 2, vw - TIP_W - 8));
  const arrowLeft = Math.max(12, Math.min(rect.left + rect.width / 2 - tipLeft - 6, TIP_W - 24));
  const tipStyle = below
    ? { left: tipLeft, top: ring.top + ring.height + GAP }
    : { left: tipLeft, bottom: window.innerHeight - ring.top + GAP };

  return (
    <div className="spotlight">
      <div className="spotlight__ring" style={{ left: `${ring.left}px`, top: `${ring.top}px`, width: `${ring.width}px`, height: `${ring.height}px` }} />
      <div ref={tipRef} className="spotlight__tip" data-side={below ? 'below' : 'above'} style={{ ...tipStyle, width: TIP_W }} role="group" aria-label="Zacznij tutaj">
        <span className="spotlight__arrow" style={{ left: arrowLeft }} aria-hidden="true" />
        <b className="spotlight__title">Zacznij tutaj</b>
        <p className="spotlight__text">{TEXT[target]}</p>
        <button ref={okRef} type="button" className="btn btn--primary" onClick={close}>Rozumiem</button>
      </div>
    </div>
  );
}
