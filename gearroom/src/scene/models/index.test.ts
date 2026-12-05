import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../../domain/categories';
import { MODELS } from './index';

describe('MODELS', () => {
  it('has a model for every category', () => {
    for (const { value } of CATEGORIES) expect(typeof (MODELS as Record<string, unknown>)[value], value).toBe('function');
  });
});
