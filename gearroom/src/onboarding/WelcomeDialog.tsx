import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useAuthStore } from '../auth/useAuthStore';
import { useGearStore } from '../store/useGearStore';
import { MOBILE_QUERY } from '../styles/breakpoints';
import { play } from '../ui/motion/play';
import { DURATION } from '../ui/motion/tokens';
import { useMediaQuery } from '../ui/useMediaQuery';
import { useModalDialog } from '../ui/useModalDialog';
import '../ui/shared.css';
import { Step } from './HelpPanel';
import { WELCOME, tutorialCards } from './helpContent';
import { useOnboardingStore } from './useOnboardingStore';
import './WelcomeDialog.css';
import { focusOnOpen } from '../ui/quietFocus';

/** One native `<dialog>` for the welcome screen and the tutorial cards (mounted by AppShell, after the workspace is loaded). */
export function WelcomeDialog({ hasExplore }: { hasExplore: boolean }) {
  const open = useOnboardingStore((s) => s.dialog != null);
  return open ? <OpenWelcomeDialog hasExplore={hasExplore} /> : null;
}

function Art({ base, alt }: { base: string; alt: string }) {
  return (
    <picture className="welcome__art">
      <source media={MOBILE_QUERY} srcSet={`${base}-mobile.webp`} />
      <img src={`${base}-desktop.webp`} alt={alt} />
    </picture>
  );
}

function OpenWelcomeDialog({ hasExplore }: { hasExplore: boolean }) {
  const screen = useOnboardingStore((s) => s.dialog);
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const role = useGearStore((s) => (s.data.users.find((u) => u.id === s.currentUserId)?.role === 'admin' ? 'admin' : 'member'));
  const workspaceName = useAuthStore((s) => s.membership?.workspaceName ?? '');
  const cards = tutorialCards({ role, isMobile, hasExplore });
  const [index, setIndex] = useState(0);
  const last = cards.length - 1;
  const at = Math.min(index, last);
  const card = cards[at];
  const titleId = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const cardTitleRef = useRef<HTMLHeadingElement>(null);

  const backRef = useRef<HTMLButtonElement>(null);
  const toAccount = useRef(false);

  // Pomiń / Escape: the opener (Help's „Uruchom”) is gone by then, so focus returns to the account button, as Help's own close does.
  // finishTutorial is not this path: the spotlight takes focus there.
  const closeCards = () => {
    toAccount.current = true;
    useOnboardingStore.getState().closeDialog();
  };
  useEffect(() => () => {
    if (toAccount.current) document.querySelector<HTMLElement>('button[aria-label="Konto"]')?.focus();
  }, []);

  const { dialogProps, focusFirst, exit } = useModalDialog((exitAnim) => {
    const s = useOnboardingStore.getState();
    exitAnim(() => (s.dialog === 'welcome' ? s.dismissWelcome(null) : closeCards()));
  });

  // The welcome screen opens with focus on its title too (focusFirst), not on „Pokaż samouczek”: same reason as below.
  // Entering the cards (from the welcome screen or from Help): focus the card title, not „Dalej”. A button focused
  // by script shows its focus ring before any key press; the title has none, is read out first and keeps the arrows working.
  useEffect(() => {
    if (screen === 'cards') focusOnOpen(cardTitleRef.current, { preventScroll: true });
  }, [screen]);

  // Wstecz turns disabled on card 1: keep keyboard focus (and the arrow keys) in the dialog.
  useEffect(() => {
    if (at === 0 && backRef.current && document.activeElement === backRef.current) nextRef.current?.focus({ preventScroll: true });
  }, [at]);

  // A short slide-fade when the card changes (not on the first one shown).
  const shown = useRef(at);
  useEffect(() => {
    if (shown.current === at) return;
    shown.current = at;
    const el = cardRef.current;
    const anim = el && play(el, [{ opacity: 0, transform: 'translateX(8px)' }, { opacity: 1, transform: 'none' }], { duration: DURATION.fade });
    return () => anim?.cancel();
  }, [at]);

  const go = (to: number) => setIndex(Math.max(0, Math.min(last, to)));
  const onKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => {
    dialogProps.onKeyDown(e);
    if (screen !== 'cards') return;
    if (e.key === 'ArrowRight') go(at + 1);
    else if (e.key === 'ArrowLeft') go(at - 1);
  };
  const store = useOnboardingStore.getState;

  if (screen === 'welcome') {
    return (
      <dialog {...dialogProps} className="welcome" aria-labelledby={titleId}>
        <div className="welcome__inner">
          <Art base="/tutorial/welcome" alt="" />
          <div className="welcome__body">
            <span className="welcome__eyebrow">{workspaceName}</span>
            <h2 ref={focusFirst} id={titleId} tabIndex={-1} className="welcome__title">{WELCOME.title}</h2>
            <p className="welcome__lead">{WELCOME.lead}</p>
            <ul className="welcome__points">
              {WELCOME.points.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </div>
          <div className="welcome__actions">
            <button type="button" className="welcome__ghost" onClick={() => exit(() => store().dismissWelcome(null))}>{WELCOME.secondary}</button>
            <button type="button" className="btn btn--primary welcome__primary" onClick={() => store().dismissWelcome('cards')}>{WELCOME.primary}</button>
          </div>
          <p className="welcome__hint">{WELCOME.hint}</p>
        </div>
      </dialog>
    );
  }

  return (
    <dialog {...dialogProps} onKeyDown={onKeyDown} className="welcome" aria-labelledby={titleId}>
      <div className="welcome__inner">
        <div ref={cardRef} className="welcome__card">
          {card.image && <Art base={card.image} alt={card.imageAlt} />}
          <div className="welcome__body">
            <div className="welcome__cardhead">
              <span className="welcome__eyebrow" aria-live="polite">{at + 1} / {cards.length}</span>
              <button type="button" className="welcome__ghost welcome__skip" onClick={() => exit(closeCards)}>Pomiń</button>
            </div>
            <h2 ref={cardTitleRef} id={titleId} tabIndex={-1} className="welcome__title welcome__title--card">{card.title}</h2>
            <p className="welcome__lead"><Step text={card.body} /></p>
          </div>
        </div>
        <div className="welcome__actions">
          <button ref={backRef} type="button" className="btn" disabled={at === 0} onClick={() => go(at - 1)}>Wstecz</button>
          <span className="welcome__dots" aria-hidden="true">
            {cards.map((c, i) => <i key={c.id} className={i === at ? 'is-on' : undefined} />)}
          </span>
          {at === last ? (
            <button ref={nextRef} type="button" className="btn btn--primary welcome__primary welcome__primary--nav" onClick={() => exit(() => store().finishTutorial())}>Zakończ</button>
          ) : (
            <button ref={nextRef} type="button" className="btn btn--primary welcome__primary welcome__primary--nav" onClick={() => go(at + 1)}>Dalej</button>
          )}
        </div>
      </div>
    </dialog>
  );
}
