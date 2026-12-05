import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../../domain/categories';
import { MODEL_BOUNDS } from '../layout';
import { boundsFor, MODELS, modelFor } from './index';

describe('MODELS', () => {
  it('has a model for every category', () => {
    for (const { value } of CATEGORIES) expect(typeof (MODELS as Record<string, unknown>)[value], value).toBe('function');
  });
});

describe('modelFor / boundsFor', () => {
  it('fall back to the accessory model and bounds for an unknown category', () => {
    expect(modelFor('hanging-rack')).toBe(MODELS.accessory);
    expect(boundsFor('hanging-rack')).toBe(MODEL_BOUNDS.accessory);
  });
  it('return the category entry for a known category', () => {
    expect(modelFor('headphones')).toBe(MODELS.headphones);
    expect(boundsFor('headphones')).toBe(MODEL_BOUNDS.headphones);
  });
});
