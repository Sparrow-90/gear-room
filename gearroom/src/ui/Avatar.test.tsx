import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Avatar } from './Avatar';
import { avatarColorIndex, initials } from './avatarInitials';

describe('initials', () => {
  it.each([
    ['Mateusz Wróbel', 'MW'],
    ['Ola', 'OL'],
    ['  ', '?'],
    ['', '?'],
    ['anna maria nowak', 'AN'],
    ['Jan Maria Rokita', 'JR'],
    ['Łukasz Żak', 'ŁŻ'],
    ['  Jan   Kowalski ', 'JK'],
  ])('%j -> %s', (name, expected) => expect(initials(name)).toBe(expected));
});

describe('avatarColorIndex', () => {
  const seedIds = [
    'a0000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000002',
    'a0000000-0000-0000-0000-000000000003',
    'b0000000-0000-0000-0000-000000000001',
  ];
  it('is stable and within 0-5', () => {
    for (const id of seedIds) {
      expect(avatarColorIndex(id)).toBe(avatarColorIndex(id));
      expect(avatarColorIndex(id)).toBeGreaterThanOrEqual(0);
      expect(avatarColorIndex(id)).toBeLessThanOrEqual(5);
    }
  });
  it('differs for at least 3 of 4 seed ids', () => {
    expect(new Set(seedIds.map(avatarColorIndex)).size).toBeGreaterThanOrEqual(3);
  });
});

describe('<Avatar>', () => {
  it('is aria-hidden, shows initials, carries size and color classes', () => {
    const { container } = render(<Avatar id="u1" name="Mateusz Wróbel" size={32} />);
    const el = container.firstElementChild as HTMLElement;
    expect(el).toHaveAttribute('aria-hidden', 'true');
    expect(el).toHaveTextContent('MW');
    expect(el).toHaveClass('avatar', 'avatar--32');
    expect(el.dataset.color).toBe(String(avatarColorIndex('u1') + 1));
  });
  it('supports size 24', () => {
    const { container } = render(<Avatar id="u1" name="Ola" size={24} />);
    expect(container.firstElementChild).toHaveClass('avatar--24');
  });
});

describe('Avatar — były członek', () => {
  it('pokazuje neutralny znak na wyciszonym tle zamiast inicjałów', async () => {
    const { FORMER_MEMBER } = await import('./actorName');
    const { container } = render(<Avatar id="gone-1" name={FORMER_MEMBER} size={24} />);
    const el = container.querySelector('.avatar');
    expect(el).toHaveTextContent('?');
    expect(el).toHaveAttribute('data-color', 'none');
    expect(el).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('Avatar — piksele z lat 90.', () => {
  it('rysuje jeden path na tle koloru osoby i bez inicjałów', () => {
    const { container } = render(<Avatar id="u1" name="Mateusz Wróbel" size={32} avatarKey="dir90" />);
    const el = container.querySelector('.avatar') as HTMLElement;
    expect(el).toHaveAttribute('aria-hidden', 'true');
    expect(el.dataset.color).toBe(String(avatarColorIndex('u1') + 1));
    expect(el).not.toHaveTextContent('MW');
    const svg = el.querySelector('svg') as SVGElement;
    expect(svg).toHaveAttribute('viewBox', '0 0 24 24');
    expect(svg).toHaveAttribute('shape-rendering', 'crispEdges');
    expect(svg.querySelectorAll('*')).toHaveLength(1);
    expect(svg.querySelectorAll('path')).toHaveLength(1);
    expect(svg.querySelector('path')?.getAttribute('d')).toMatch(/^M/);
  });
  it('wraca do inicjałów dla null i nieznanego klucza', () => {
    for (const key of [null, undefined, '../x']) {
      const { container, unmount } = render(<Avatar id="u1" name="Mateusz Wróbel" size={24} avatarKey={key} />);
      expect(container.querySelector('svg')).toBeNull();
      expect(container.firstElementChild).toHaveTextContent('MW');
      unmount();
    }
  });
  it('były członek zostaje z "?" mimo klucza', async () => {
    const { FORMER_MEMBER } = await import('./actorName');
    const { container } = render(<Avatar id="g" name={FORMER_MEMBER} size={24} avatarKey="op90" />);
    expect(container.querySelector('svg')).toBeNull();
    expect(container.firstElementChild).toHaveTextContent('?');
  });
});
