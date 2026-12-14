import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { isEditable } from './isEditable';
import './BottomSheet.css';
import { focusOnOpen } from './quietFocus';

interface BottomSheetProps {
  open: boolean;
  onClose(): void;
  title: string;
  /** Sheet only: a quiet line under the title (e.g. „KAMERA · GR-0001”). */
  subtitle?: string;
  /**
   * Desktop: render as the static side column instead of a sheet. Both modes share one element tree,
   * so crossing the breakpoint keeps the children mounted (an open dialog and its typed text survive).
   */
  docked?: boolean;
  /** Sheet only: the handle's „Zwiń panel” calls this instead of collapsing to the header (e.g. back to a peek bar). */
  onCollapse?: () => void;
  children?: ReactNode;
}

/**
 * Mobile detail panel pinned to the bottom edge: collapsed header (~72 px) or expanded to 70vh.
 * With `docked` it is the desktop side panel and is always shown (`open` only matters for the sheet).
 */
export function BottomSheet({ open, onClose, title, subtitle, docked = false, onCollapse, children }: BottomSheetProps) {
  if (!open && !docked) return null;
  return <OpenSheet onClose={onClose} title={title} subtitle={subtitle} docked={docked} onCollapse={onCollapse}>{children}</OpenSheet>;
}

function OpenSheet({ onClose, title, subtitle, docked, onCollapse, children }: Omit<BottomSheetProps, 'open'> & { docked: boolean }) {
  const [expanded, setExpanded] = useState(true);
  const titleId = useId();
  const bodyId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Only the mount counts: crossing the breakpoint or a new selection in an open sheet must not move focus.
  const openedAsSheet = useRef(!docked);

  useEffect(() => {
    if (!openedAsSheet.current) return;
    const root = rootRef.current;
    const returnTo = document.activeElement;
    // Never pull focus out of a modal dialog (ActionDialog) or out of the sheet itself.
    if (!returnTo?.closest('dialog[open]') && !(root && returnTo && root.contains(returnTo))) {
      focusOnOpen(titleRef.current, { preventScroll: true });
    }
    return () => {
      const now = document.activeElement;
      // Restore only when focus would otherwise be lost: it was in the sheet or already fell to <body>.
      const lost = !now || now === document.body || (root?.contains(now) ?? false);
      if (lost && returnTo instanceof HTMLElement && returnTo !== document.body && returnTo.isConnected) {
        returnTo.focus({ preventScroll: true });
      }
    };
  }, []);

  useEffect(() => {
    if (docked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || isEditable(e.target)) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, docked]);

  return (
    <div
      ref={rootRef}
      className={docked ? 'side-panel' : 'bottom-sheet'}
      role={docked ? 'complementary' : 'region'}
      aria-label={docked ? 'Panel szczegółów' : undefined}
      aria-labelledby={docked ? undefined : titleId}
      data-expanded={docked ? undefined : expanded}
    >
      {!docked && (
        <header className="bottom-sheet__head">
          <button
            type="button"
            className="bottom-sheet__handle"
            aria-expanded={expanded}
            aria-controls={bodyId}
            aria-label={expanded ? 'Zwiń panel' : 'Rozwiń panel'}
            onClick={() => (expanded && onCollapse ? onCollapse() : setExpanded((v) => !v))}
          >
            <span className="bottom-sheet__grip" aria-hidden="true" />
          </button>
          <div className="bottom-sheet__titles">
            <h2 ref={titleRef} id={titleId} tabIndex={-1} className="bottom-sheet__title">{title}</h2>
            {subtitle && <p className="bottom-sheet__sub">{subtitle}</p>}
          </div>
          <button type="button" className="bottom-sheet__close" aria-label="Zamknij panel" onClick={onClose}>
            <span aria-hidden="true">×</span>
          </button>
        </header>
      )}
      {/* Kept mounted while collapsed so an in-progress checkout or return keeps its state.
          Always the same element in both modes so the children are never remounted. */}
      <div id={bodyId} className={docked ? undefined : 'bottom-sheet__body'} hidden={!docked && !expanded}>
        {children}
      </div>
    </div>
  );
}
