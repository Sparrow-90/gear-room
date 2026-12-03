import { describe, expect, it } from 'vitest';
import { groupByCategory } from './groupByCategory';
import type { Category } from './types';

const item = (name: string, category: Category) => ({ name, category });

describe('groupByCategory', () => {
  it('orders groups like CATEGORIES and sorts names within a group', () => {
    const groups = groupByCategory([
      item('Żarówka', 'light'),
      item('Sony', 'camera'),
      item('Aputure', 'light'),
    ]);
    expect(groups.map((g) => g.category)).toEqual(['camera', 'light']);
    expect(groups[0].label).toBe('Kamera');
    expect(groups[1].items.map((i) => i.name)).toEqual(['Aputure', 'Żarówka']);
  });

  it('sorts Polish letters correctly', () => {
    const [g] = groupByCategory([item('Łata', 'light'), item('Lampa', 'light'), item('Zoom', 'light')]);
    expect(g.items.map((i) => i.name)).toEqual(['Lampa', 'Łata', 'Zoom']);
  });

  it('returns no groups for an empty list', () => {
    expect(groupByCategory([])).toEqual([]);
  });
});
