import { useLayoutEffect, useRef, useState } from 'react';
import { tooltipPlacement, type GearTooltipContent, type TooltipPlacement } from './gearTooltip.ts';

/**
 * Tooltip DOM rendered inside a drei `<Html>` whose origin is the anchor point (top centre of the gear). The box sits
 * on the side chosen by `tooltipPlacement` (measured against the enclosing `.scene`), with its arrow on the anchor.
 */
export function GearTooltip({ content, instant }: { content: GearTooltipContent | undefined; instant: boolean }) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<TooltipPlacement>('top');
  const { name, meta, status, checkedOut, holder } = content ?? {};

  useLayoutEffect(() => {
    const anchor = anchorRef.current?.getBoundingClientRect();
    const tip = tipRef.current?.getBoundingClientRect();
    const scene = anchorRef.current?.closest('.scene')?.getBoundingClientRect();
    if (!anchor || !tip || !scene) return;
    setPlacement(tooltipPlacement(
      { x: anchor.left - scene.left, y: anchor.top - scene.top },
      { w: tip.width, h: tip.height },
      { w: scene.width, h: scene.height },
    ));
  }, [name, meta, status, holder]);

  if (!content) return null;
  return (
    <div ref={anchorRef} className="gear-tip-anchor">
      <div ref={tipRef} className="gear-tip" data-placement={placement} data-instant={instant}>
        <b className="gear-tip__name">{name}</b>
        <span className="gear-tip__meta">{meta}</span>
        <span className="gear-tip__row">
          <span className={checkedOut ? 'gear-tip__status gear-tip__status--out' : 'gear-tip__status'}>{status}</span>
          {holder && <span>przez {holder}</span>}
        </span>
      </div>
    </div>
  );
}
