import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createShelfSeed } from '../domain/seed';
import { useGearStore } from '../store/useGearStore';
import { BuildLibrary } from './BuildLibrary';
import { BuildToolbar } from './BuildToolbar';

const st = () => useGearStore.getState();
const ORDER = [
  ['shelf', 'Regał'],
  ['cabinet', 'Szafa'],
  ['table', 'Stół'],
  ['case', 'Walizka'],
  ['hanger', 'Wieszak'],
  ['pegboard', 'Tablica'],
  ['stand_box', 'Box'],
] as const;

const stubMobile = (mobile: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: mobile, media: query, addEventListener: () => {}, removeEventListener: () => {} }));

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState({ ...useGearStore.getInitialState(), data: createShelfSeed() });
  stubMobile(false);
  act(() => {
    st().setCurrentUser('u-admin');
    st().enterBuild();
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('BuildLibrary — kafelki mebli', () => {
  it('grupa „Dodaj moduł” ma 7 kafelków w kolejności, z miniaturą i podpisem', () => {
    render(<BuildLibrary />);
    const group = screen.getByRole('group', { name: 'Dodaj moduł' });
    const buttons = within(group).getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Dodaj regał', 'Dodaj szafę', 'Dodaj stół', 'Dodaj walizkę', 'Dodaj wieszak', 'Dodaj tablicę', 'Dodaj box']);
    buttons.forEach((b, i) => {
      const [type, label] = ORDER[i];
      const img = b.querySelector('img')!;
      expect(img).toHaveAttribute('src', `/fixtures/${type}.png`);
      expect(img).toHaveAttribute('alt', '');
      expect(b).toHaveTextContent(label);
    });
  });

  it('„Dodaj regał” dodaje regał (pierwsze wolne miejsce) i go wybiera', async () => {
    const user = userEvent.setup();
    render(<BuildLibrary />);
    await user.click(screen.getByRole('button', { name: 'Dodaj regał' }));
    const added = st().build!.draft.at(-1)!;
    expect(added).toMatchObject({ type: 'shelf', rotation: 0 });
    expect(st().build!.selectedId).toBe(added.id);
  });

  it('„Dodaj tablicę” dodaje tablicę przy ścianie', async () => {
    const user = userEvent.setup();
    render(<BuildLibrary />);
    await user.click(screen.getByRole('button', { name: 'Dodaj tablicę' }));
    expect(st().build!.draft.at(-1)).toMatchObject({ type: 'pegboard', rotation: 0 });
  });

  it('brak miejsca → komunikat w pasku; znika, gdy draft się zmieni', async () => {
    const user = userEvent.setup();
    render(<><BuildToolbar /><BuildLibrary /></>);
    act(() => {
      while (st().addDraftFixture('table'));
    });
    // The loop's own failed add already counts: start from a changed draft.
    act(() => st().removeDraftFixture(st().build!.draft.at(-1)!.id));
    act(() => { st().addDraftFixture('table'); });
    expect(screen.getByRole('status')).toHaveTextContent('');
    await user.click(screen.getByRole('button', { name: 'Dodaj stół' }));
    expect(screen.getByRole('status')).toHaveTextContent('Brak wolnego miejsca w pokoju');
    act(() => st().removeDraftFixture(st().build!.draft.at(-1)!.id));
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('wieszak bez miejsca na ścianach → komunikat', async () => {
    const user = userEvent.setup();
    render(<><BuildToolbar /><BuildLibrary /></>);
    await user.click(screen.getByRole('button', { name: 'Dodaj wieszak' }));
    expect(st().build!.draft.at(-1)).toMatchObject({ type: 'hanger', rotation: 0, x: -3.25 });
    act(() => {
      while (st().addDraftFixture('hanger'));
    });
    await user.click(screen.getByRole('button', { name: 'Dodaj wieszak' }));
    expect(screen.getByRole('status')).toHaveTextContent('Brak wolnego miejsca w pokoju');
  });

  it('poza trybem budowy kafelków nie ma', () => {
    act(() => st().exitBuild());
    render(<BuildLibrary />);
    expect(screen.queryByRole('group', { name: 'Dodaj moduł' })).not.toBeInTheDocument();
  });

  it('na telefonie kafelków nie ma', () => {
    stubMobile(true);
    render(<BuildLibrary />);
    expect(screen.queryByRole('group', { name: 'Dodaj moduł' })).not.toBeInTheDocument();
  });

  it('pasek trybu budowy nie ma już przycisków mebli', () => {
    render(<BuildToolbar />);
    expect(screen.queryByRole('group', { name: 'Dodaj moduł' })).not.toBeInTheDocument();
    for (const [, label] of ORDER) expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
  });
});
