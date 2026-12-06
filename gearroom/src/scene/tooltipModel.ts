import { selectAssetView, statusLabel } from '../domain/selectors';
import type { GearState } from '../domain/types';
import { actorName } from '../ui/actorName';

export interface GearTooltipContent { name: string; meta: string; status: string; checkedOut: boolean; holder?: string }

/** What the 3D hover tooltip says about an asset: name, `code · slot`, status label and, when checked out, who has it. */
export function gearTooltip(data: GearState, assetId: string): GearTooltipContent | undefined {
  const view = selectAssetView(data, assetId);
  if (!view) return undefined;
  const { asset, homeSlot, loan } = view;
  const content: GearTooltipContent = {
    name: asset.name,
    meta: homeSlot ? `${asset.assetCode} · ${homeSlot.label}` : asset.assetCode,
    status: statusLabel(asset.status),
    checkedOut: asset.status === 'CHECKED_OUT',
  };
  if (content.checkedOut && loan) content.holder = actorName(data, loan.borrowerId);
  return content;
}

export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

/**
 * Side of the anchor the tooltip goes on: the first of top, bottom, right, left where the whole box (centred on the
 * anchor along that side, `gap` px away) stays inside `bounds`; top when none fits.
 */
export function tooltipPlacement(
  anchor: { x: number; y: number },
  tip: { w: number; h: number },
  bounds: { w: number; h: number },
  gap = 8,
): TooltipPlacement {
  const { x, y } = anchor;
  const { w, h } = tip;
  const fitsX = (left: number) => left >= 0 && left + w <= bounds.w;
  const fitsY = (top: number) => top >= 0 && top + h <= bounds.h;
  const options: [TooltipPlacement, boolean][] = [
    ['top', fitsX(x - w / 2) && fitsY(y - gap - h)],
    ['bottom', fitsX(x - w / 2) && fitsY(y + gap)],
    ['right', fitsX(x + gap) && fitsY(y - h / 2)],
    ['left', fitsX(x - gap - w) && fitsY(y - h / 2)],
  ];
  return options.find(([, fits]) => fits)?.[0] ?? 'top';
}

/**
 * Shared hover delay: the first tooltip waits `delay` ms; moving on to the next gear within `warmFor` ms of the last
 * tooltip closing opens it at once. It also lets a tooltip that is fading out step aside for the next one:
 * `handedOff()` says whether another hover started since the last close, and `leave(stop)` registers the fading
 * tooltip so the next `open()` removes it at once (returns an unregister function).
 */
export function createHoverDelay({ delay = 300, warmFor = 300, now = Date.now }: {
  delay?: number;
  warmFor?: number;
  now?: () => number;
} = {}): { open(): number; close(): void; handedOff(): boolean; leave(stop: () => void): () => void } {
  let closedAt = -Infinity;
  let openedSinceClose = false;
  let leaving: (() => void) | null = null;
  return {
    open: () => {
      openedSinceClose = true;
      const stop = leaving;
      leaving = null;
      stop?.();
      return now() - closedAt <= warmFor ? 0 : delay;
    },
    close: () => {
      closedAt = now();
      openedSinceClose = false;
    },
    handedOff: () => openedSinceClose,
    leave: (stop) => {
      leaving = stop;
      return () => { if (leaving === stop) leaving = null; };
    },
  };
}
