import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import type { FixtureType } from '../domain/types';
import { useGearStore } from '../store/useGearStore';
import { MOBILE_QUERY } from '../styles/breakpoints';
import { useMediaQuery } from './useMediaQuery';
import './Build.css';

const TYPES: FixtureType[] = ['shelf', 'cabinet', 'table', 'case', 'hanger', 'pegboard', 'stand_box'];

/** Thumbnail of a fixture type, rendered by `npm run thumbs` (see gallery/Thumb). */
const thumb = (type: FixtureType) => `${import.meta.env.BASE_URL}fixtures/${type}.png`;

/**
 * Build-mode fixture library: a row of picture tiles at the bottom of the scene, above the camera controls.
 * A tile adds its fixture at the first free spot; „Brak wolnego miejsca” shows in the build toolbar. Not on a phone.
 */
/** Accusative form for the button name („Dodaj szafę”), so screen readers read proper Polish. */
const ADD_NAME: Record<FixtureType, string> = {
  shelf: 'regał', cabinet: 'szafę', table: 'stół', case: 'walizkę', hanger: 'wieszak', pegboard: 'tablicę', stand_box: 'box',
};

export function BuildLibrary() {
  const building = useGearStore((s) => s.build != null);
  const isMobile = useMediaQuery(MOBILE_QUERY);
  if (!building || isMobile) return null;

  return (
    <div className="build-library">
      <div className="build-library__row" role="group" aria-label="Dodaj moduł">
        {TYPES.map((t) => (
          <button
            key={t}
            type="button"
            className="build-library__tile"
            aria-label={`Dodaj ${ADD_NAME[t]}`}
            onClick={() => useGearStore.getState().addDraftFixture(t)}
          >
            <img className="build-library__img" src={thumb(t)} alt="" width={72} height={72} draggable={false} />
            <span className="build-library__caption">{FIXTURE_TYPES[t].label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
