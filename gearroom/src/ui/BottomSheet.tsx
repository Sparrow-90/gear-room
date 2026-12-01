import { useEffect, useId, useState, type ReactNode } from 'react';
import './BottomSheet.css';

interface BottomSheetProps {
  open: boolean;
  onClose(): void;
  title: string;
  children?: ReactNode;
}

/** Mobile detail panel pinned to the bottom edge: collapsed header (~72 px) or expanded to 70vh. */
export function BottomSheet({ open, onClose, title, children }: BottomSheetProps) {
  if (!open) return null;
  return <OpenSheet onClose={onClose} title={title}>{children}</OpenSheet>;
}

/** Escape inside a form field belongs to the field; closing the sheet there would discard the form. */
function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.matches('input, textarea, select') || target.isContentEditable;
}

function OpenSheet({ onClose, title, children }: Omit<BottomSheetProps, 'open'>) {
  const [expanded, setExpanded] = useState(true);
  const titleId = useId();
  const bodyId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || isEditable(e.target)) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <section className="bottom-sheet" data-expanded={expanded} aria-labelledby={titleId}>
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
      {/* Kept mounted while collapsed so an in-progress checkout or return keeps its state. */}
      <div id={bodyId} className="bottom-sheet__body" hidden={!expanded}>
        {children}
      </div>
    </section>
  );
}
