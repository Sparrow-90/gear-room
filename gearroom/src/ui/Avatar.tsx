import { avatarColorIndex, initials } from './avatarInitials';
import './Avatar.css';

export interface AvatarProps {
  id: string;
  name: string;
  size: 24 | 32;
}

/** Decorative: the person's name is always rendered next to it. */
export function Avatar({ id, name, size }: AvatarProps) {
  return (
    <span className={`avatar avatar--${size}`} data-color={avatarColorIndex(id) + 1} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
