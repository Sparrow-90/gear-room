import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../../domain/categories';
import { MODEL_BOUNDS } from '../layout';
import { boundsFor, hangsDown, MODELS, MODELS_BY_MOUNT, modelFor } from './index';
import { LightStandModel } from './LightStandModel';

describe('MODELS_BY_MOUNT', () => {
  it('has a model for every category under at least one mount', () => {
    for (const { value } of CATEGORIES) {
      const found = Object.values(MODELS_BY_MOUNT).some((m) => typeof (m as Record<string, unknown>)[value] === 'function');
      expect(found, value).toBe(true);
    }
  });
  it('the shelf map is MODELS; the light stand has only a hook model', () => {
    expect(MODELS_BY_MOUNT.shelf).toBe(MODELS);
    expect((MODELS as Record<string, unknown>).light_stand).toBeUndefined();
    expect(MODELS_BY_MOUNT.hook.light_stand).toBe(LightStandModel);
  });
});

describe('modelFor / boundsFor', () => {
  it('fall back to the accessory model and bounds for an unknown category', () => {
    expect(modelFor('hanging-rack', 'shelf')).toBe(MODELS.accessory);
    expect(modelFor('hanging-rack', 'hook')).toBe(MODELS.accessory);
    expect(boundsFor('hanging-rack')).toBe(MODEL_BOUNDS.accessory);
  });
  it('return the category entry for a known category', () => {
    expect(modelFor('headphones', 'shelf')).toBe(MODELS.headphones);
    expect(boundsFor('headphones')).toBe(MODEL_BOUNDS.headphones);
  });
  it('pick the hook model of a hanging category', () => {
    expect(modelFor('light_stand', 'hook')).toBe(LightStandModel);
    expect(boundsFor('light_stand')).toBe(MODEL_BOUNDS.light_stand);
  });
  it('fall back to the shelf model, then the accessory model, when a mount has no model', () => {
    expect(modelFor('camera', 'hook')).toBe(MODELS.camera);
    expect(modelFor('light_stand', 'shelf')).toBe(MODELS.accessory);
  });
});

describe('hangsDown', () => {
  it('is true only when the drawn model is a hook model', () => {
    expect(hangsDown('light_stand', 'hook')).toBe(true);
    expect(hangsDown('camera', 'hook')).toBe(false);
    expect(hangsDown('light_stand', 'shelf')).toBe(false);
    expect(hangsDown('hanging-rack', 'hook')).toBe(false);
  });
});
