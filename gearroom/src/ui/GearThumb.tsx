import { useState } from 'react';
import { CATEGORIES } from '../domain/categories';
import './GearThumb.css';

const KNOWN: ReadonlySet<string> = new Set(CATEGORIES.map((c) => c.value));

/** Image of a category's gear model, rendered by `npm run thumbs -- gear` (see gallery/Thumb); unknown → accessory. */
const gearThumbSrc = (category: string) =>
  `${import.meta.env.BASE_URL}gear/${KNOWN.has(category) ? category : 'accessory'}.png`;

/**
 * Decorative thumbnail of a piece of gear (its category's 3D model) on a paper tile: the name is always next to it.
 * `round`: a circle, for the overlapping stacks in the side panel. An image that fails to load leaves the empty tile
 * (no broken-image icon). Keyed by `src` so a new category gets a fresh try.
 */
export function GearThumb(props: { category: string; size: number; round?: boolean }) {
  return <Thumb key={gearThumbSrc(props.category)} {...props} />;
}

function Thumb({ category, size, round = false }: { category: string; size: number; round?: boolean }) {
  const [broken, setBroken] = useState(false);
  const className = round ? 'gear-thumb gear-thumb--round' : 'gear-thumb';
  if (broken) return <span className={className} style={{ width: size, height: size }} aria-hidden="true" />;
  return (
    <img
      className={className}
      src={gearThumbSrc(category)}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setBroken(true)}
    />
  );
}
