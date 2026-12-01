import { useEffect, useId } from 'react';
import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import { layoutIssueMessage, useGearStore } from '../store/useGearStore';
import { issueFixtureIds } from '../domain/layout';
import { useDraftIssues } from './useDraftIssues';
import './shared.css';
import './Build.css';

/** Keys typed into a form field belong to the field. */
const isEditable = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.matches('input, textarea, select') || t.isContentEditable);

/** Side panel in build mode: the selected draft fixture (name, rotate, remove) and the layout problems. */
export function BuildPanel() {
  const build = useGearStore((s) => s.build);
  const data = useGearStore((s) => s.data);
  const issues = useDraftIssues();
  const nameId = useId();
  const store = useGearStore.getState;
  const selectedId = build?.selectedId ?? null;
  const fixture = selectedId ? build?.draft.find((f) => f.id === selectedId) : undefined;

  // R rotates the selected fixture; never while typing, with a modifier (Ctrl/Cmd+R reloads) or under a modal.
  useEffect(() => {
    if (!fixture) return;
    const id = fixture.id;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'r' && e.key !== 'R') return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented) return;
      if (isEditable(e.target) || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      store().rotateDraftFixture(id);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [fixture, store]);

  if (!build) return null;

  const shown = fixture ? issues.filter((i) => issueFixtureIds(i).includes(fixture.id)) : issues;
  const others = issues.length - shown.length;

  return (
    <section className="build-panel" aria-label="Panel modułu">
      {fixture ? (
        <>
          <h2 className="build-panel__title">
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
              Obróć o 90°
            </button>
            <button type="button" className="btn" onClick={() => store().removeDraftFixture(fixture.id)}>Usuń moduł</button>
          </div>
          <p className="build-panel__hint">Przeciągnij moduł na scenie, aby go przesunąć. Klawisz R obraca.</p>
        </>
      ) : (
        <p className="build-panel__hint">
          Kliknij moduł na scenie, aby go wybrać, i przeciągnij, aby przesunąć. Nowe moduły dodasz z paska nad sceną.
        </p>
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
