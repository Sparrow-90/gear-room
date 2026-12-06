import { useLayoutEffect, useRef } from 'react';
import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import type { FixtureType } from '../domain/types';
import { useGearStore } from '../store/useGearStore';
import { MOBILE_QUERY } from '../styles/breakpoints';
import { noteKeyboardAction } from './motion/inputModality';
import { play } from './motion/play';
import { DURATION, TILE_ROT, staggerDelays } from './motion/tokens';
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
  return <LibraryRow />;
}

/**
 * Mounted only while the library shows, so every entry into build mode replays the cascade once: tiles „spill out”
 * from below with irregular delays (--stagger) and a slight tilt that straightens. WAAPI, no React render per frame;
 * `fill: backwards` holds the start frame during the delay and leaves no override afterwards (hover/press keep working).
 * Tiles stay clickable throughout.
 */
function LibraryRow() {
  const rowRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const tiles = rowRef.current?.querySelectorAll<HTMLElement>('.build-library__tile') ?? [];
    const delays = staggerDelays(tiles.length);
    const anims = [...tiles].map((tile, i) =>
      play(
        tile,
        [
          { opacity: 0, transform: `translateY(16px) rotate(${TILE_ROT[i % TILE_ROT.length]}deg) scale(0.96)` },
          { opacity: 1, transform: 'none' },
        ],
        { duration: DURATION.tile, delay: delays[i] },
      ),
    );
    return () => anims.forEach((a) => a?.cancel());
  }, []);

  return (
    <div className="build-library">
      <div ref={rowRef} className="build-library__row" role="group" aria-label="Dodaj moduł">
        {TYPES.map((t) => (
          <button
            key={t}
            type="button"
            className="build-library__tile"
            aria-label={`Dodaj ${ADD_NAME[t]}`}
            onClick={(e) => {
              // Enter/Space on a tile (detail 0): the new fixture appears without the drop.
              if (e.detail === 0) noteKeyboardAction();
              useGearStore.getState().addDraftFixture(t);
            }}
          >
            <img className="build-library__img" src={thumb(t)} alt="" width={72} height={72} draggable={false} />
            <span className="build-library__caption">{FIXTURE_TYPES[t].label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
