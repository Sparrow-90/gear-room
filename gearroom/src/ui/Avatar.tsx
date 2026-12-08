import { DELETED_USER, FORMER_MEMBER } from './actorName';
import { avatarColorIndex, initials } from './avatarInitials';
import { isAvatarKey, pathFor } from './avatars/presets';
import './Avatar.css';

export interface AvatarProps {
  id: string | null;
  name: string;
  size: 24 | 32 | 48 | 64 | 72;
  /** 90s pixel avatar preset; null/unknown falls back to initials. */
  avatarKey?: string | null;
}

/**
 * Decorative: the person's name is always rendered next to it. A former member (no longer in `data.users`) gets a
 * neutral glyph on a muted background instead of initials of the placeholder label.
 */
export function Avatar({ id, name, size, avatarKey }: AvatarProps) {
  const former = name === FORMER_MEMBER || name === DELETED_USER;
  const pixels = !former && isAvatarKey(avatarKey) ? avatarKey : null;
  return (
    <span
      className={`avatar avatar--${size}`}
      data-color={former ? 'none' : avatarColorIndex(id ?? '') + 1}
      aria-hidden="true"
    >
      {pixels ? (
        <svg className="avatar__pixels" viewBox="0 0 24 24" shapeRendering="crispEdges" focusable="false">
          <path d={pathFor(pixels)} fill="currentColor" />
        </svg>
      ) : former ? '?' : initials(name)}
    </span>
  );
}
