import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../../domain/categories';
import { HANGING_BOUNDS, MODEL_BOUNDS } from '../layout';
import { boundsFor, hangsDown, MODELS, MODELS_BY_MOUNT, MODELS_BY_NAME, modelFor } from './index';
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

/** Peg limits: pegs are 0.3 m apart, the strip is 0.2 m deep, the top row hangs 0.44 m above the bottom one. */
const PEG = { w: 0.28, d: 0.2, drop: 0.38 };

describe('peg models (pegboard)', () => {
  it('headphones and cable have their own peg model', () => {
    expect(MODELS_BY_NAME.peg.headphones).toBeTypeOf('function');
    expect(MODELS_BY_NAME.peg.cable).toBeTypeOf('function');
    expect(MODELS_BY_NAME.peg.headphones).not.toBe(MODELS.headphones);
    expect(MODELS_BY_NAME.peg.cable).not.toBe(MODELS.cable);
    expect(MODELS.cable).not.toBe(MODELS.accessory);
  });
  it('hang down from the peg; other categories fall back to their shelf model', () => {
    expect(hangsDown('headphones', 'peg')).toBe(true);
    expect(hangsDown('cable', 'peg')).toBe(true);
    expect(hangsDown('headphones', 'shelf')).toBe(false);
    expect(hangsDown('camera', 'peg')).toBe(false);
    expect(hangsDown('headphones', 'hook')).toBe(false);
  });
  it('hanging bounds differ from the lying ones and fit the peg', () => {
    expect(boundsFor('headphones', 'peg')).not.toEqual(boundsFor('headphones', 'shelf'));
    expect(boundsFor('cable', 'peg')).not.toEqual(boundsFor('cable', 'shelf'));
    for (const category of ['headphones', 'cable']) {
      const [w, h, d] = boundsFor(category, 'peg');
      expect(w, `${category} width`).toBeLessThanOrEqual(PEG.w);
      expect(d, `${category} depth`).toBeLessThanOrEqual(PEG.d);
      expect(h, `${category} drop`).toBeLessThanOrEqual(PEG.drop);
    }
  });
  it('boundsFor without a mount, or for a fallback model, stays the shelf bounds', () => {
    expect(boundsFor('headphones')).toBe(MODEL_BOUNDS.headphones);
    expect(boundsFor('headphones', 'shelf')).toBe(MODEL_BOUNDS.headphones);
    expect(boundsFor('camera', 'peg')).toBe(MODEL_BOUNDS.camera);
    expect(boundsFor('light_stand', 'hook')).toBe(MODEL_BOUNDS.light_stand);
  });
  it('every hanging model has hanging bounds', () => {
    for (const mount of ['hook', 'peg'] as const) {
      for (const category of Object.keys(MODELS_BY_MOUNT[mount])) {
        expect((HANGING_BOUNDS[mount] as Record<string, unknown>)[category], `${mount}:${category}`).toBeDefined();
      }
    }
  });
});
