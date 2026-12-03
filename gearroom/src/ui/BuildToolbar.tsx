import { useRef, useState } from 'react';
import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import type { Fixture, FixtureType } from '../domain/types';
import { uuid } from '../lib/uuid';
import { errorMessage, layoutIssueMessage, useGearStore } from '../store/useGearStore';
import { MOBILE_QUERY } from '../styles/breakpoints';
import { useMediaQuery } from './useMediaQuery';
import { useDraftIssues } from './useDraftIssues';
import './shared.css';
import './Build.css';

const TYPES: FixtureType[] = ['shelf', 'cabinet', 'table', 'case'];

/** Bar above the scene in build mode: fixture library, cancel and save. */
export function BuildToolbar() {
  const build = useGearStore((s) => s.build);
  const lastError = useGearStore((s) => s.lastError);
  const serverIssues = useGearStore((s) => s.layoutIssues);
  const data = useGearStore((s) => s.data);
  const changedRemotely = useGearStore((s) => s.layoutChangedRemotely);
  const issues = useDraftIssues();
  // The draft a failed add was tried on: „Brak wolnego miejsca” holds only until the draft changes.
  const [noRoomDraft, setNoRoomDraft] = useState<Fixture[] | null>(null);
  const isMobile = useMediaQuery(MOBILE_QUERY);
  // The store error is global: show it only after a save attempt from this bar, until the draft changes again.
  const [attempts, setAttempts] = useState(0);
  const [savedDraft, setSavedDraft] = useState<unknown>(null);
  const store = useGearStore.getState;
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  // One operationId per draft state: a retry of the same draft (e.g. after NETWORK) is idempotent on the server,
  // a changed draft is a new operation.
  const opRef = useRef<{ draft: Fixture[]; id: string } | null>(null);

  if (!build) return null;

  const add = (type: FixtureType) => {
    const before = build.draft;
    setNoRoomDraft(store().addDraftFixture(type) ? null : before);
  };
  const save = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setAttempts((n) => n + 1);
    setSavedDraft(build.draft);
    if (opRef.current?.draft !== build.draft) opRef.current = { draft: build.draft, id: uuid() };
    try {
      if (await store().saveBuild(opRef.current.id)) opRef.current = null;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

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
          // Resized to a phone mid-build: editing needs the desktop scene, so only leaving is offered (the draft is kept).
          <p className="build-toolbar__msg build-toolbar__note">Tryb budowy jest dostępny na komputerze</p>
        ) : (
          <div className="build-toolbar__group" role="group" aria-label="Dodaj moduł">
            {TYPES.map((t) => (
              <button key={t} type="button" className="btn" onClick={() => add(t)}>{FIXTURE_TYPES[t].label}</button>
            ))}
          </div>
        )}
        <p className="build-toolbar__msg" role="status">{noRoomDraft === build.draft ? 'Brak wolnego miejsca w pokoju' : ''}</p>
        {attempts > 0 && lastError && savedDraft === build.draft && (
          <p key={attempts} className="build-toolbar__msg build-toolbar__msg--error" role="alert">
            {errorMessage[lastError]}
            {lastError === 'INVALID_LAYOUT' && serverIssues?.map((issue, i) => (
              <span key={i} className="build-toolbar__issue"> {layoutIssueMessage(issue, data, build.draft)}</span>
            ))}
          </p>
        )}
        <div className="build-toolbar__group build-toolbar__end">
          <button type="button" className="btn" onClick={() => store().exitBuild()}>Anuluj</button>
          {!isMobile && (
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy || !build.dirty || issues.length > 0}
              onClick={() => void save()}
            >
              Zapisz układ
            </button>
          )}
        </div>
      </div>
      {changedRemotely && (
        <div className="build-warning" role="alert">
          <p className="build-warning__msg">Ktoś właśnie zmienił układ pokoju — zapis może się nie udać.</p>
          <button type="button" className="btn" onClick={discardMine}>Odrzuć moje zmiany</button>
        </div>
      )}
    </>
  );
}
