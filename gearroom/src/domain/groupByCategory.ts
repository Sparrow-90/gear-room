import { CATEGORIES } from './categories';
import type { Category } from './types';

export interface CategoryGroup<T> {
  category: Category;
  label: string;
  items: T[];
}

/** Groups items by category in `CATEGORIES` order, names sorted (Polish collation); empty groups are omitted. */
export function groupByCategory<T extends { category: Category; name: string }>(items: T[]): CategoryGroup<T>[] {
  return CATEGORIES.map(({ value, label }) => ({
    category: value,
    label,
    items: items.filter((i) => i.category === value).sort((a, b) => a.name.localeCompare(b.name, 'pl')),
  })).filter((g) => g.items.length > 0);
}
