import { useEffect, useId, useRef } from 'react';
import { FIXTURE_TYPES, GRID } from '../domain/fixtureTypes';
import { layoutIssueMessage, useGearStore } from '../store/useGearStore';
import { issueFixtureIds } from '../domain/layout';
import { turnAboutCentre } from '../scene/viewQuarter';
import { useDraftIssues } from './useDraftIssues';
import './shared.css';
import './Build.css';

/** Keys typed into a form field belong to the field. */
const isEditable = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.matches('input, textarea, select') || t.isContentEditable);

/** A build shortcut applies only without Ctrl/Cmd/Alt, outside form fields and with no modal open. */
const isShortcut = (e: KeyboardEvent) =>
  !(e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented)
  && !isEditable(e.target) && !document.querySelector('dialog[open]');

/**
 * Arrow key → grid step on the floor in the default view quarter: ←/→ along x, ↑ away from the camera (−z), ↓ towards
 * it (+z). In a turned view the step turns with the camera (turnAboutCentre), so the keys keep their screen directions.
 */
const ARROW_STEP: Record<string, [number, number]> = {
  ArrowLeft: [-GRID, 0],
  ArrowRight: [GRID, 0],
  ArrowUp: [0, -GRID],
  ArrowDown: [0, GRID],
};

/** Name shown for a draft fixture; an empty label falls back to „<Typ> <litera>”. */
const fixtureName = (f: { label: string; type: keyof typeof FIXTURE_TYPES; prefix: string }) =>
  f.label.trim() || `${FIXTURE_TYPES[f.type].label} ${f.prefix}`;

/** Side panel in build mode: the selected draft fixture (name, rotate, remove) and the layout problems. */
export function BuildPanel() {
  const build = useGearStore((s) => s.build);
  const data = useGearStore((s) => s.data);
  const issues = useDraftIssues();
  const nameId = useId();
  const store = useGearStore.getState;
  const selectedId = build?.selectedId ?? null;
  const fixture = selectedId ? build?.draft.find((f) => f.id === selectedId) : undefined;

  // Keyboard editing of the selected fixture: R rotates (not on auto-repeat), arrows move one grid step (auto-repeat
  // allowed, so holding a key keeps moving). Never while typing, with a modifier (Ctrl/Cmd+R reloads) or under a modal.
  const fixtureId = fixture?.id;
  useEffect(() => {
    if (!fixtureId) return;
    const onKey = (e: KeyboardEvent) => {
      const rotate = e.key === 'r' || e.key === 'R';
      const step = ARROW_STEP[e.key];
      // Shift+R is still R (as before); Shift+arrow is left to the browser (text selection, scrolling).
      if ((!rotate && !step) || !isShortcut(e) || (rotate && e.repeat) || (step && e.shiftKey)) return;
      e.preventDefault();
      if (rotate) return store().rotateDraftFixture(fixtureId);
      // Current position at key time, not from the render that installed the listener.
      const f = store().build?.draft.find((d) => d.id === fixtureId);
      const [dx, , dz] = turnAboutCentre([step[0], 0, step[1]], store().viewQuarter);
      if (f) store().moveDraftFixture(fixtureId, f.x + dx, f.z + dz);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [fixtureId, store]);

  // Choosing from the list unmounts the list button; move focus to the fixture heading so the keyboard user keeps
  // their place in the panel (not to the name field, which would swallow the arrow keys).
  const titleRef = useRef<HTMLHeadingElement>(null);
  const focusTitle = useRef(false);
  useEffect(() => {
    if (fixtureId && focusTitle.current) titleRef.current?.focus();
    focusTitle.current = false;
  }, [fixtureId]);

  if (!build) return null;

  // A wall-mounted fixture hangs on the back or left wall: „rotating” it moves it to the other wall.
  const onTheWall = fixture ? FIXTURE_TYPES[fixture.type].wallMounted : false;
  const shown = fixture ? issues.filter((i) => issueFixtureIds(i).includes(fixture.id)) : issues;
  const others = issues.length - shown.length;

  return (
    <section className="build-panel" aria-label="Panel modułu">
      {fixture ? (
        <>
          <h2 className="build-panel__title" ref={titleRef} tabIndex={-1}>
            {FIXTURE_TYPES[fixture.type].label} {fixture.prefix}
          </h2>
          <label className="build-panel__field" htmlFor={nameId}>Nazwa</label>
          <input
            id={nameId}
            className="build-panel__input"
            value={fixture.label}
            onChange={(e) => store().renameDraftFixture(fixture.id, e.target.value)}
          />
          <div className="build-panel__actions">
            <button type="button" className="btn" aria-keyshortcuts="R" onClick={() => store().rotateDraftFixture(fixture.id)}>
              {onTheWall ? 'Przenieś na drugą ścianę' : 'Obróć o 90°'}
            </button>
            <button type="button" className="btn" onClick={() => store().removeDraftFixture(fixture.id)}>Usuń moduł</button>
          </div>
          <p className="build-panel__hint">
            Przeciągnij moduł na scenie lub użyj strzałek, aby go przesunąć.
            {onTheWall ? ' Moduł przyciąga się do tylnej albo lewej ściany. Klawisz R przenosi na drugą ścianę.' : ' Klawisz R obraca.'}
          </p>
        </>
      ) : (
        <>
          <p className="build-panel__hint">
            Kliknij moduł na scenie lub wybierz go z listy, aby go edytować. Nowe moduły dodasz z kafelków na dole sceny.
          </p>
          <ul className="build-panel__list" aria-label="Moduły w układzie">
            {build.draft.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  className="btn build-panel__item"
                  onClick={() => {
                    focusTitle.current = true;
                    store().selectDraftFixture(f.id);
                  }}
                >
                  {fixtureName(f)}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div role="alert" className="build-panel__issues">
        {shown.length > 0 && (
          <>
            <h3 className="build-panel__subtitle">Problemy układu</h3>
            <ul>
              {shown.map((issue) => {
                const msg = layoutIssueMessage(issue, data, build.draft);
                return <li key={`${issue.code}:${issueFixtureIds(issue).join(',')}`}>{msg}</li>;
              })}
            </ul>
          </>
        )}
      </div>
      {others > 0 && <p className="build-panel__hint">Pozostałe problemy w układzie: {others}</p>}
    </section>
  );
}
