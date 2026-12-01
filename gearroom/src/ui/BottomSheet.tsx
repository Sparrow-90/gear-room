import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import './BottomSheet.css';

interface BottomSheetProps {
  open: boolean;
  onClose(): void;
  title: string;
  /**
   * Desktop: render as the static side column instead of a sheet. Both modes share one element tree,
   * so crossing the breakpoint keeps the children mounted (an open dialog and its typed text survive).
   */
  docked?: boolean;
  children?: ReactNode;
}

/**
 * Mobile detail panel pinned to the bottom edge: collapsed header (~72 px) or expanded to 70vh.
 * With `docked` it is the desktop side panel and is always shown (`open` only matters for the sheet).
 */
export function BottomSheet({ open, onClose, title, docked = false, children }: BottomSheetProps) {
  if (!open && !docked) return null;
  return <OpenSheet onClose={onClose} title={title} docked={docked}>{children}</OpenSheet>;
}

/** Escape inside a form field belongs to the field; closing the sheet there would discard the form. */
function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.matches('input, textarea, select') || target.isContentEditable;
}

function OpenSheet({ onClose, title, docked, children }: Omit<BottomSheetProps, 'open'> & { docked: boolean }) {
  const [expanded, setExpanded] = useState(true);
  const titleId = useId();
  const bodyId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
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
            onClick={() => setExpanded((v) => !v)}
          >
            <span className="bottom-sheet__grip" aria-hidden="true" />
          </button>
          <h2 id={titleId} className="bottom-sheet__title">{title}</h2>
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
