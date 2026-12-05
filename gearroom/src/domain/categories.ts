import type { Category } from './types';

/** Asset categories in display order, with Polish labels. */
export const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'camera', label: 'Kamera' },
  { value: 'lens', label: 'Obiektyw' },
  { value: 'microphone', label: 'Mikrofon' },
  { value: 'wireless', label: 'Mikroport' },
  { value: 'headphones', label: 'Słuchawki' },
  { value: 'light', label: 'Lampa' },
  { value: 'light_stand', label: 'Statyw oświetleniowy' },
  { value: 'tripod', label: 'Statyw' },
  { value: 'battery', label: 'Akumulator' },
  { value: 'recorder', label: 'Rejestrator' },
  { value: 'cable', label: 'Kabel' },
  { value: 'accessory', label: 'Akcesoria' },
];

export function categoryLabel(c: Category): string {
  return CATEGORIES.find((x) => x.value === c)?.label ?? c;
}
