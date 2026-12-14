import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useGearStore } from '../store/useGearStore';
import { play } from '../ui/motion/play';
import { DURATION } from '../ui/motion/tokens';
import { HELP_ABOUT, helpSections } from './helpContent';
import { useOnboardingStore } from './useOnboardingStore';
import { MOBILE_QUERY } from '../styles/breakpoints';
import { isEditable } from '../ui/isEditable';
import { useMediaQuery } from '../ui/useMediaQuery';
import './HelpPanel.css';
import { focusOnOpen } from '../ui/quietFocus';

/** Exact UI labels, rendered as small bordered chips. Longest first so "+ DODAJ SPRZĘT" wins over shorter overlaps. */
const UI_LABELS = [
  'Dodaj sprzęt tutaj', '+ DODAJ SPRZĘT', '+ Zaproś osobę', 'Zapisz układ', 'Tryb budowy', 'Utwórz link',
  'AKTYWNOŚĆ', 'EXPLORE', 'ZESPÓŁ', 'LISTA', 'Pobierz', 'Zwróć',
];
const LABEL_RE = new RegExp(`(${UI_LABELS.map((l) => l.replace(/[+]/g, '\\$&')).join('|')})`, 'u');

export function Step({ text }: { text: string }) {
  return (
    <>
      {text.split(LABEL_RE).map((part, i) =>
        i % 2 === 1 ? <span key={i} className="ui">{part}</span> : <Fragment key={i}>{part}</Fragment>,
      )}
    </>
  );
}

/** Mounts the body only while open, so the accordion starts with the first item expanded on every opening. */
export function HelpPanel({ hasExplore }: { hasExplore: boolean }) {
  const open = useOnboardingStore((s) => s.helpOpen);
  return open ? <HelpPanelBody hasExplore={hasExplore} /> : null;
}

function HelpPanelBody({ hasExplore }: { hasExplore: boolean }) {
  const open = true;
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const role = useGearStore((s) => (s.data.users.find((u) => u.id === s.currentUserId)?.role === 'admin' ? 'admin' : 'member'));
  const panelRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const uid = useId();
  const sections = helpSections({ role, isMobile, hasExplore });
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set([sections[0]?.id]));

  const close = (returnFocus: boolean) => {
    useOnboardingStore.getState().closeHelp();
    if (returnFocus) document.querySelector<HTMLElement>('button[aria-label="Konto"]')?.focus();
  };

  useLayoutEffect(() => {
    if (!open) return;
    focusOnOpen(headingRef.current, { preventScroll: true });
    const el = panelRef.current;
    const anim = el && play(el, [{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], { duration: DURATION.panel });
    return () => anim?.cancel();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || isEditable(e.target)) return;
      close(true);
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t || panelRef.current?.contains(t) || t.closest('button[aria-label="Konto"]')) return;
      close(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  if (!open) return null;

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const groups = [
    { key: 'daily', caption: 'Codzienna praca' },
    { key: 'setup', caption: 'Urządzanie magazynu' },
  ] as const;

  return (
    <aside ref={panelRef} className="help-panel" role="dialog" aria-modal="false" aria-labelledby={`${uid}-title`}>
      <div className="help-panel__head">
        <h2 id={`${uid}-title`} ref={headingRef} tabIndex={-1}>Pomoc</h2>
        <button type="button" className="help-panel__close" aria-label="Zamknij" onClick={() => close(true)}>×</button>
      </div>
      <div className="help-panel__body">
        <p className="help-panel__about">{HELP_ABOUT}</p>
        <div className="help-panel__cta">
          <p><b>Samouczek</b>Krótkie karty, około minuty</p>
          <button type="button" className="help-panel__run" onClick={() => useOnboardingStore.getState().startTutorial()}>Uruchom</button>
        </div>
        {groups.map(({ key, caption }) => {
          const items = sections.filter((s) => s.group === key);
          if (items.length === 0) return null;
          return (
            <Fragment key={key}>
              <span className="help-panel__group">{caption}</span>
              <div className="help-panel__acc">
                {items.map((s) => {
                  const isOpen = expanded.has(s.id);
                  return (
                    <div key={s.id} className="help-panel__item">
                      <button
                        type="button"
                        className="help-panel__q"
                        aria-expanded={isOpen}
                        aria-controls={`${uid}-${s.id}`}
                        onClick={() => toggle(s.id)}
                      >
                        <span>{s.title}{s.adminOnly && <span className="help-panel__tag" aria-hidden="true">admin</span>}</span>
                        <span aria-hidden="true">{isOpen ? '−' : '+'}</span>
                      </button>
                      <div id={`${uid}-${s.id}`} className="help-panel__a" hidden={!isOpen}>
                        <ol>{s.steps.map((t, i) => <li key={i}><Step text={t} /></li>)}</ol>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Fragment>
          );
        })}
      </div>
    </aside>
  );
}
