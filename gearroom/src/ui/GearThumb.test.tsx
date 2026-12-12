import { fireEvent, render } from '@testing-library/react';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../domain/categories';
import { GearThumb } from './GearThumb';

const srcOf = (category: string) => render(<GearThumb category={category} size={30} />).container.querySelector('img')!.getAttribute('src')!;

describe('GearThumb', () => {
  it('dekoracyjny obrazek kategorii: pusty alt, rozmiar, lazy', () => {
    const { container } = render(<GearThumb category="camera" size={96} />);
    const img = container.querySelector('img')!;
    expect(img).toHaveAttribute('src', '/gear/camera.png');
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('width', '96');
    expect(img).toHaveAttribute('height', '96');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveClass('gear-thumb');
    expect(img).not.toHaveClass('gear-thumb--round');
  });

  it('round: okrągły kafelek', () => {
    const { container } = render(<GearThumb category="lens" size={30} round />);
    expect(container.querySelector('img')).toHaveClass('gear-thumb--round');
  });

  it('nieznana kategoria → akcesoria', () => {
    expect(srcOf('drone')).toBe('/gear/accessory.png');
  });

  it.each(CATEGORIES.map((c) => c.value))('%s: plik public/gear/%s.png istnieje', (c) => {
    expect(existsSync(join(process.cwd(), 'public', srcOf(c)))).toBe(true);
  });

  it('obrazek się nie wczytał: zostaje pusty kafelek tej samej wielkości, bez ikony zepsutego obrazka', () => {
    const { container } = render(<GearThumb category="camera" size={96} round />);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    const tile = container.querySelector('.gear-thumb') as HTMLElement;
    expect(tile).toHaveClass('gear-thumb--round');
    expect(tile).toHaveAttribute('aria-hidden', 'true');
    expect(tile.style.width).toBe('96px');
    expect(tile.style.height).toBe('96px');
  });
});
