import { describe, expect, it } from 'vitest';
import { HELP_ABOUT, WELCOME, helpSections, tutorialCards, type Ctx } from './helpContent';

const base: Ctx = { role: 'admin', isMobile: false, hasExplore: true };
const ids = (c: Ctx) => tutorialCards(c).map((x) => x.id);

describe('tutorialCards', () => {
  it('admin desktop with explore → all five cards', () => {
    expect(ids(base)).toEqual(['checkout', 'return', 'build', 'add', 'start']);
  });
  it('admin mobile → build card says build mode works on desktop', () => {
    const build = tutorialCards({ ...base, isMobile: true }).find((c) => c.id === 'build');
    expect(build?.body).toContain('Tryb budowy działa na komputerze');
  });
  it('member → checkout, return, start', () => {
    expect(ids({ ...base, role: 'member' })).toEqual(['checkout', 'return', 'start']);
  });
  it('no explore → no build card; checkout and add mention LISTA, not EXPLORE', () => {
    const cards = tutorialCards({ ...base, hasExplore: false });
    expect(cards.map((c) => c.id)).toEqual(['checkout', 'return', 'add', 'start']);
    for (const id of ['checkout', 'add']) {
      const body = cards.find((c) => c.id === id)!.body;
      expect(body).toContain('LISTA');
      expect(body).not.toContain('EXPLORE');
    }
  });
  it('start card has no image', () => {
    expect(tutorialCards(base).find((c) => c.id === 'start')?.image).toBeNull();
  });
});

describe('helpSections', () => {
  it('member help → no setup group', () => {
    const s = helpSections({ ...base, role: 'member' });
    expect(s.some((x) => x.group === 'setup' || x.adminOnly)).toBe(false);
  });
  it('admin help → setup has add-gear, build, invite', () => {
    const setup = helpSections(base).filter((x) => x.group === 'setup').map((x) => x.id);
    expect(setup).toEqual(['add-gear', 'build', 'invite']);
  });
  it('no explore → 3D and build sections say 3D is unavailable', () => {
    const s = helpSections({ ...base, hasExplore: false });
    for (const id of ['view-3d', 'build']) {
      const text = s.find((x) => x.id === id)!.steps.join(' ');
      expect(text).toContain('niedostępny');
      expect(text).not.toContain('EXPLORE');
    }
  });
});

describe('no explore add flow', () => {
  it('points to + DODAJ SPRZĘT, not Dodaj sprzęt tutaj', () => {
    const ctx = { ...base, hasExplore: false };
    const texts = [
      tutorialCards(ctx).find((c) => c.id === 'add')!.body,
      helpSections(ctx).find((x) => x.id === 'add-gear')!.steps.join(' '),
    ];
    for (const t of texts) {
      expect(t).not.toContain('Dodaj sprzęt tutaj');
      expect(t).toContain('+ DODAJ SPRZĘT');
    }
  });
});

describe('texts', () => {
  it('contain no gendered forms', () => {
    const all: string[] = [HELP_ABOUT, ...Object.values(WELCOME).flat()];
    for (const role of ['admin', 'member'] as const) {
      for (const hasExplore of [true, false]) {
        for (const isMobile of [true, false]) {
          const ctx = { role, hasExplore, isMobile };
          for (const s of helpSections(ctx)) all.push(s.title, ...s.steps);
          for (const c of tutorialCards(ctx)) all.push(c.title, c.body, c.imageAlt);
        }
      }
    }
    for (const t of all) expect(t).not.toMatch(/\b(sam|sama|pobrałeś|pobrałaś|zrobiłeś|zrobiłaś)\b/i);
  });
});
