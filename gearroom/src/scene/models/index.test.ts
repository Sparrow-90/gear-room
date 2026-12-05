import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../../domain/categories';
import { HANGING_BOUNDS, MODEL_BOUNDS, STAND_BOUNDS } from '../layout';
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

describe('stand models (stand box)', () => {
  it('tripod and light stand have their own standing model; the lying tripod is gone', () => {
    expect(MODELS_BY_NAME.stand.tripod).toBeTypeOf('function');
    expect(MODELS_BY_NAME.stand.light_stand).toBeTypeOf('function');
    expect(MODELS_BY_NAME.stand.light_stand).not.toBe(LightStandModel);
    expect((MODELS as Record<string, unknown>).tripod).toBeUndefined();
    expect(modelFor('tripod', 'stand')).toBe(MODELS_BY_NAME.stand.tripod);
    expect(modelFor('light_stand', 'stand')).toBe(MODELS_BY_NAME.stand.light_stand);
  });
  it('a tripod or light stand outside the box falls back sanely (hook model, else the accessory)', () => {
    expect(modelFor('light_stand', 'hook')).toBe(LightStandModel);
    expect(modelFor('tripod', 'shelf')).toBe(MODELS.accessory);
    expect(modelFor('tripod', 'hook')).toBe(MODELS.accessory);
    expect(boundsFor('tripod', 'shelf')).toEqual(MODEL_BOUNDS.accessory);
  });
  it('stand models stand (origin at the floor), the hook model still hangs', () => {
    expect(hangsDown('light_stand', 'stand')).toBe(false);
    expect(hangsDown('tripod', 'stand')).toBe(false);
    expect(hangsDown('light_stand', 'hook')).toBe(true);
    expect(hangsDown('camera', 'stand')).toBe(false);
  });
  it('boundsFor picks the standing bounds in the box, the hanging ones on the hook', () => {
    expect(boundsFor('tripod', 'stand')).toBe(STAND_BOUNDS.tripod);
    expect(boundsFor('light_stand', 'stand')).toBe(STAND_BOUNDS.light_stand);
    expect(boundsFor('light_stand', 'hook')).toBe(MODEL_BOUNDS.light_stand);
    expect(boundsFor('camera', 'stand')).toBe(MODEL_BOUNDS.camera);
  });
  it('standing bounds: about 0.85 m tripod, about 1 m light stand, at most 0.24 m across and deep', () => {
    const [tw, th, td] = STAND_BOUNDS.tripod;
    expect(th).toBeGreaterThanOrEqual(0.8);
    expect(th).toBeLessThanOrEqual(0.9);
    expect(tw).toBeLessThanOrEqual(0.24);
    expect(td).toBeLessThanOrEqual(0.24);
    const [lw, lh, ld] = STAND_BOUNDS.light_stand;
    expect(lh).toBeGreaterThanOrEqual(0.95);
    expect(lh).toBeLessThanOrEqual(1.05);
    expect(lw).toBeLessThanOrEqual(0.24);
    expect(ld).toBeLessThanOrEqual(0.24);
  });
  it('every stand model has standing bounds', () => {
    for (const category of Object.keys(MODELS_BY_MOUNT.stand)) {
      expect((STAND_BOUNDS as Record<string, unknown>)[category], category).toBeDefined();
    }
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
