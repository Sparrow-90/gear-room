import { useState } from 'react';
import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import type { Fixture, FixtureType } from '../domain/types';
import { errorMessage, layoutIssueMessage, useGearStore } from '../store/useGearStore';
import { MOBILE_QUERY } from '../styles/breakpoints';
import { useMediaQuery } from './useMediaQuery';
import './shared.css';
import './Build.css';

const TYPES: FixtureType[] = ['shelf', 'cabinet', 'table', 'case', 'hanger', 'pegboard', 'stand_box'];

/** Bar above the scene in build mode: fixture library and messages. Save and cancel live in the camera controls. */
export function BuildToolbar() {
  const build = useGearStore((s) => s.build);
  const lastError = useGearStore((s) => s.lastError);
  const serverIssues = useGearStore((s) => s.layoutIssues);
  const data = useGearStore((s) => s.data);
  const changedRemotely = useGearStore((s) => s.layoutChangedRemotely);
  // The draft a failed add was tried on: „Brak wolnego miejsca” holds only until the draft changes.
  const [noRoomDraft, setNoRoomDraft] = useState<Fixture[] | null>(null);
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const store = useGearStore.getState;

  if (!build) return null;

  const add = (type: FixtureType) => {
    const before = build.draft;
    setNoRoomDraft(store().addDraftFixture(type) ? null : before);
  };
  // The store error is global: show it only for the last save attempt, until the draft changes again.
  const attempt = build.attempt && build.attempt.draft === build.draft && lastError ? build.attempt : null;

  // Someone else saved a layout meanwhile: saving this draft will likely fail. The draft stays until the user decides.
  const discardMine = () => {
    store().exitBuild();
    void store().reloadWorkspace();
  };

  return (
    <>
      <div className="build-toolbar" role="toolbar" aria-label="Tryb budowy">
        <span className="build-toolbar__title">TRYB BUDOWY</span>
        {isMobile ? (
          // Resized to a phone mid-build: editing needs the desktop scene, so only „Anuluj” is offered (the draft is kept).
          <p className="build-toolbar__msg build-toolbar__note">Tryb budowy jest dostępny na komputerze</p>
        ) : (
          <div className="build-toolbar__group" role="group" aria-label="Dodaj moduł">
            {TYPES.map((t) => (
              <button key={t} type="button" className="btn" onClick={() => add(t)}>{FIXTURE_TYPES[t].label}</button>
            ))}
          </div>
        )}
        <p className="build-toolbar__msg" role="status">{noRoomDraft === build.draft ? 'Brak wolnego miejsca w pokoju' : ''}</p>
        {attempt && lastError && (
          <p key={attempt.n} className="build-toolbar__msg build-toolbar__msg--error" role="alert">
            {errorMessage[lastError]}
            {lastError === 'INVALID_LAYOUT' && serverIssues?.map((issue, i) => (
              <span key={i} className="build-toolbar__issue"> {layoutIssueMessage(issue, data, build.draft)}</span>
            ))}
          </p>
        )}
      </div>
      {changedRemotely && (
        <div className="build-warning" role="alert">
          <p className="build-warning__msg">Ktoś właśnie zmienił układ pokoju — zapis może się nie udać.</p>
          {/* Disabled while saving: leaving mid-save would let the save's result land on a later build. */}
          <button type="button" className="btn" disabled={build.saving} onClick={discardMine}>Odrzuć moje zmiany</button>
        </div>
      )}
    </>
  );
}
