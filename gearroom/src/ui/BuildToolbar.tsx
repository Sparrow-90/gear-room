import { useState } from 'react';
import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import type { FixtureType } from '../domain/types';
import { uuid } from '../lib/uuid';
import { errorMessage, useGearStore } from '../store/useGearStore';
import { useDraftIssues } from './useDraftIssues';
import './shared.css';
import './Build.css';

const TYPES: FixtureType[] = ['shelf', 'cabinet', 'table', 'case'];

/** Bar above the scene in build mode: fixture library, cancel and save. */
export function BuildToolbar() {
  const build = useGearStore((s) => s.build);
  const lastError = useGearStore((s) => s.lastError);
  const issues = useDraftIssues();
  const [noRoom, setNoRoom] = useState(false);
  // The store error is global: show it only after a save attempt from this bar, until the draft changes again.
  const [attempts, setAttempts] = useState(0);
  const [savedDraft, setSavedDraft] = useState<unknown>(null);
  const store = useGearStore.getState;

  if (!build) return null;

  const add = (type: FixtureType) => setNoRoom(!store().addDraftFixture(type));
  const save = () => {
    setAttempts((n) => n + 1);
    setSavedDraft(build.draft);
    store().saveBuild(uuid());
  };

  return (
    <div className="build-toolbar" role="toolbar" aria-label="Tryb budowy">
      <span className="build-toolbar__title">TRYB BUDOWY</span>
      <div className="build-toolbar__group" role="group" aria-label="Dodaj moduł">
        {TYPES.map((t) => (
          <button key={t} type="button" className="btn" onClick={() => add(t)}>{FIXTURE_TYPES[t].label}</button>
        ))}
      </div>
      <p className="build-toolbar__msg" role="status">{noRoom ? 'Brak wolnego miejsca w pokoju' : ''}</p>
      {attempts > 0 && lastError && savedDraft === build.draft && (
        <p key={attempts} className="build-toolbar__msg build-toolbar__msg--error" role="alert">{errorMessage[lastError]}</p>
      )}
      <div className="build-toolbar__group build-toolbar__end">
        <button type="button" className="btn" onClick={() => store().exitBuild()}>Anuluj</button>
        <button
          type="button"
          className="btn btn--primary"
          disabled={!build.dirty || issues.length > 0}
          onClick={save}
        >
          Zapisz układ
        </button>
      </div>
    </div>
  );
}
