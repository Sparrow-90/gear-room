import { createShelfSeed } from '../domain/seed';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { MOBILE_QUERY } from '../styles/breakpoints';
import { resetInputModality, wasKeyboardAction } from '../ui/motion/inputModality';
import { AppShell } from '../ui/AppShell';
import { BuildToolbar } from '../ui/BuildToolbar';
import type { CameraRigHandle } from './CameraRig';
import { SceneControls } from './SceneControls';
import { toastText, useToastStore } from '../ui/toast/toastStore';

const st = () => useGearStore.getState();
const rig = createRef<CameraRigHandle>();

function stubPhone(phone: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: phone && query === MOBILE_QUERY,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

/**
 * Replaces the store's saveBuild with `rpc`, keeping the store's own bookkeeping around it
 * (saving flag, recorded attempt, one call at a time) so the controls behave as with a real save.
 */
function fakeSave(rpc: (operationId?: string) => Promise<boolean>) {
  useGearStore.setState({
    saveBuild: async (operationId) => {
      const { build } = st();
      if (!build || build.saving) return false;
      useGearStore.setState({ build: { ...build, saving: true, attempt: { draft: build.draft, n: (build.attempt?.n ?? 0) + 1 } } });
      const ok = await rpc(operationId);
      useGearStore.setState((s) => (s.build ? { build: { ...s.build, saving: false } } : {}));
      return ok;
    },
  });
}

const saveBtn = (n: number) => screen.getByRole('button', { name: `Zapisz układ (${n})` });

const toasts = () => useToastStore.getState().toasts.map(toastText);

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState({ ...useGearStore.getInitialState(), data: createShelfSeed() });
  stubPhone(false);
  act(() => st().setCurrentUser('u-admin'));
});
afterEach(() => vi.unstubAllGlobals());

describe('SceneControls — poza trybem budowy', () => {
  it('admin na komputerze: kamera i „Tryb budowy”, który wchodzi w tryb budowy', async () => {
    const user = userEvent.setup();
    render(<SceneControls rig={rig} />);
    for (const name of ['Widok domyślny', 'Przybliż', 'Oddal', 'Tryb budowy']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: /Zapisz układ/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tryb budowy' }));
    expect(st().build).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Tryb budowy' })).not.toBeInTheDocument();
  });

  it('członek nie widzi „Tryb budowy”', () => {
    act(() => st().setCurrentUser('u-member'));
    render(<SceneControls rig={rig} />);
    expect(screen.getByRole('button', { name: 'Widok domyślny' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tryb budowy' })).not.toBeInTheDocument();
  });

  it('na telefonie nie ma „Tryb budowy”', () => {
    stubPhone(true);
    render(<SceneControls rig={rig} />);
    expect(screen.queryByRole('button', { name: 'Tryb budowy' })).not.toBeInTheDocument();
  });

  it('poza widokiem EXPLORE nie ma „Tryb budowy”', () => {
    act(() => useGearStore.setState({ view: 'list' }));
    render(<SceneControls rig={rig} />);
    expect(screen.queryByRole('button', { name: 'Tryb budowy' })).not.toBeInTheDocument();
  });
});

describe('SceneControls — ikony', () => {
  it('obrót i zoom to ikony SVG ukryte przed czytnikiem, z nazwą i podpowiedzią', () => {
    render(<SceneControls rig={rig} />);
    for (const name of ['Obróć widok w lewo', 'Obróć widok w prawo', 'Przybliż', 'Oddal']) {
      const button = screen.getByRole('button', { name });
      expect(button).toHaveAttribute('title', name);
      expect(button.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
      expect(button).toHaveTextContent(/^$/);
    }
  });
});

describe('SceneControls — obrót widoku', () => {
  const left = () => screen.getByRole('button', { name: 'Obróć widok w lewo' });
  const right = () => screen.getByRole('button', { name: 'Obróć widok w prawo' });

  it('obrót w prawo i w lewo zmienia ćwiartkę; „Widok domyślny” wraca do 0', async () => {
    const user = userEvent.setup();
    render(<SceneControls rig={rig} />);
    expect(st().viewQuarter).toBe(0);
    await user.click(right());
    expect(st().viewQuarter).toBe(1);
    await user.click(right());
    expect(st().viewQuarter).toBe(2);
    await user.click(left());
    expect(st().viewQuarter).toBe(1);
    await user.click(left());
    await user.click(left());
    expect(st().viewQuarter).toBe(3);
    await user.click(screen.getByRole('button', { name: 'Widok domyślny' }));
    expect(st().viewQuarter).toBe(0);
  });

  it('Enter/Spacja na przycisku obrotu (klik z detail 0) to akcja z klawiatury: obrót bez animacji', () => {
    resetInputModality();
    render(<SceneControls rig={rig} />);
    fireEvent.click(right(), { detail: 1 });
    expect(wasKeyboardAction()).toBe(false);
    fireEvent.click(right(), { detail: 0 });
    expect(wasKeyboardAction()).toBe(true);
    expect(st().viewQuarter).toBe(2);
    resetInputModality();
  });

  it('członek zespołu też obraca widok', async () => {
    const user = userEvent.setup();
    act(() => st().setCurrentUser('u-member'));
    render(<SceneControls rig={rig} />);
    await user.click(right());
    expect(st().viewQuarter).toBe(1);
  });

  it('przyciski są w trybie budowy i na telefonie', () => {
    stubPhone(true);
    act(() => st().enterBuild());
    render(<SceneControls rig={rig} />);
    expect(left()).toBeInTheDocument();
    expect(right()).toBeInTheDocument();
  });

  it('obrót nie jest zapisywany w localStorage', async () => {
    const user = userEvent.setup();
    render(<SceneControls rig={rig} />);
    await user.click(right());
    expect(JSON.stringify(Object.values(localStorage))).not.toContain('viewQuarter');
  });
});

describe('SceneControls — w trybie budowy', () => {
  beforeEach(() => act(() => st().enterBuild()));

  it('bez zmian „Zapisz układ (0)” jest nieaktywny; po dodaniu modułu „(1)” aktywny', () => {
    render(<SceneControls rig={rig} />);
    expect(saveBtn(0)).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Tryb budowy' })).not.toBeInTheDocument();
    act(() => { st().addDraftFixture('shelf'); });
    expect(saveBtn(1)).toBeEnabled();
  });

  it('powrót do zapisanego układu znów daje (0) i nieaktywny zapis', () => {
    render(<SceneControls rig={rig} />);
    act(() => { st().addDraftFixture('shelf'); });
    act(() => st().removeDraftFixture(st().build!.selectedId!));
    expect(saveBtn(0)).toBeDisabled();
  });

  it('„Anuluj” bez zmian wychodzi z trybu budowy od razu', async () => {
    const user = userEvent.setup();
    render(<AppShell scene={<SceneControls rig={rig} />} />);
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(st().build).toBeNull();
  });

  it('„Anuluj” z niezapisanymi zmianami pyta; „Wróć do edycji” zostawia szkic', async () => {
    const user = userEvent.setup();
    render(<AppShell scene={<SceneControls rig={rig} />} />);
    act(() => { st().addDraftFixture('shelf'); });
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('NIEZAPISANE ZMIANY');
    expect(dialog).toHaveTextContent('Masz niezapisane zmiany układu. Odrzucić je?');
    await user.click(screen.getByRole('button', { name: 'Wróć do edycji' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(st().build?.draft).toHaveLength(2);
  });

  it('„Anuluj” z niezapisanymi zmianami, potem „Odrzuć zmiany” wychodzi z trybu budowy', async () => {
    const user = userEvent.setup();
    render(<AppShell scene={<SceneControls rig={rig} />} />);
    act(() => { st().addDraftFixture('shelf'); });
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    await user.click(screen.getByRole('button', { name: 'Odrzuć zmiany' }));
    expect(st().build).toBeNull();
    expect(st().data.fixtures).toHaveLength(1);
  });

  it('błąd układu w szkicu blokuje zapis', () => {
    render(<SceneControls rig={rig} />);
    act(() => {
      st().addDraftFixture('cabinet');
      st().moveDraftFixture('F-B', -1, -2.75);
    });
    expect(saveBtn(1)).toBeDisabled();
  });

  it('na telefonie jest „Anuluj”, a nie ma „Zapisz układ”', () => {
    stubPhone(true);
    render(<SceneControls rig={rig} />);
    expect(screen.getByRole('button', { name: 'Anuluj' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Zapisz układ/ })).not.toBeInTheDocument();
  });

  it('„Zapisz układ” zapisuje i wychodzi z trybu budowy', async () => {
    const user = userEvent.setup();
    render(<SceneControls rig={rig} />);
    act(() => { st().addDraftFixture('case'); });
    await user.click(saveBtn(1));
    expect(st().build).toBeNull();
    expect(st().data.fixtures.map((f) => f.id)).toEqual(['F-A', 'F-B']);
    expect(toasts()).toEqual(['Zapisano układ pokoju']);
  });

  it('konflikt wersji pokazuje komunikat w pasku budowy i zostawia szkic', async () => {
    const user = userEvent.setup();
    render(<><BuildToolbar /><SceneControls rig={rig} /></>);
    act(() => { st().addDraftFixture('case'); });
    act(() => useGearStore.setState((s) => ({ build: { ...s.build!, baseVersion: 0 } })));
    await user.click(saveBtn(1));
    expect(screen.getByRole('alert')).toHaveTextContent('Układ zmienił się w międzyczasie. Wyjdź z trybu budowy i wejdź ponownie.');
    expect(st().build!.draft).toHaveLength(2);
  });
});

describe('SceneControls — zapis asynchroniczny (online)', () => {
  function pending() {
    let resolve!: (ok: boolean) => void;
    const promise = new Promise<boolean>((r) => { resolve = r; });
    return { promise, resolve };
  }
  beforeEach(() => act(() => st().enterBuild()));

  it('„Anuluj” jest nieaktywny w trakcie zapisu', async () => {
    const user = userEvent.setup();
    const call = pending();
    fakeSave(() => call.promise);
    render(<SceneControls rig={rig} />);
    act(() => { st().addDraftFixture('case'); });
    expect(screen.getByRole('button', { name: 'Anuluj' })).toBeEnabled();
    await user.click(saveBtn(1));
    expect(screen.getByRole('button', { name: 'Anuluj' })).toBeDisabled();
    await act(async () => call.resolve(false));
    expect(screen.getByRole('button', { name: 'Anuluj' })).toBeEnabled();
  });

  it('„Zapisz układ” jest nieaktywny w trakcie zapisu; błąd sieci zostawia szkic i komunikat', async () => {
    const user = userEvent.setup();
    const call = pending();
    fakeSave(() => call.promise);
    render(<><BuildToolbar /><SceneControls rig={rig} /></>);
    act(() => { st().addDraftFixture('case'); });
    await user.click(saveBtn(1));
    expect(saveBtn(1)).toBeDisabled();
    await act(async () => {
      useGearStore.setState({ lastError: 'NETWORK' });
      call.resolve(false);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Brak połączenia z serwerem. Spróbuj ponownie.');
    expect(st().build!.draft).toHaveLength(2);
    expect(saveBtn(1)).toBeEnabled();
    expect(toasts()).toEqual([]);
  });

  it('INVALID_LAYOUT z serwera pokazuje problemy z layoutIssueMessage', async () => {
    const user = userEvent.setup();
    fakeSave(() => {
      useGearStore.setState({ lastError: 'INVALID_LAYOUT', layoutIssues: [{ code: 'OUT_OF_ROOM', fixtureId: 'F-A' }] });
      return Promise.resolve(false);
    });
    render(<><BuildToolbar /><SceneControls rig={rig} /></>);
    act(() => { st().addDraftFixture('case'); });
    await user.click(saveBtn(1));
    expect(screen.getByRole('alert')).toHaveTextContent('Układ ma błędy. Popraw je przed zapisem.');
    expect(screen.getByRole('alert')).toHaveTextContent('REGAŁ A wychodzi poza pokój');
  });

  it('po NETWORK ponowienie bez zmian używa tego samego operationId; zmiana szkicu daje nowy', async () => {
    const user = userEvent.setup();
    const ops: (string | undefined)[] = [];
    fakeSave((op) => {
      ops.push(op);
      useGearStore.setState({ lastError: 'NETWORK' });
      return Promise.resolve(false);
    });
    render(<SceneControls rig={rig} />);
    act(() => { st().addDraftFixture('case'); });
    await user.click(saveBtn(1));
    await user.click(saveBtn(1));
    expect(ops).toHaveLength(2);
    expect(ops[1]).toBe(ops[0]);
    act(() => st().rotateDraftFixture('F-B'));
    await user.click(saveBtn(1));
    expect(ops[2]).not.toBe(ops[1]);
  });
});

describe('SceneControls — fokus klawiatury', () => {
  const edit = () => screen.getByRole('button', { name: 'Tryb budowy' });
  const cancel = () => screen.getByRole('button', { name: 'Anuluj' });

  it('po „Tryb budowy” fokus jest na „Anuluj” (zapis przy (0) jest nieaktywny)', async () => {
    const user = userEvent.setup();
    render(<SceneControls rig={rig} />);
    await user.click(edit());
    expect(saveBtn(0)).toBeDisabled();
    expect(cancel()).toHaveFocus();
  });

  it('po udanym zapisie fokus wraca na „Tryb budowy”', async () => {
    const user = userEvent.setup();
    render(<SceneControls rig={rig} />);
    await user.click(edit());
    act(() => { st().addDraftFixture('case'); });
    await user.click(saveBtn(1));
    expect(st().build).toBeNull();
    expect(edit()).toHaveFocus();
  });

  it('po „Anuluj” bez zmian fokus wraca na „Tryb budowy”', async () => {
    const user = userEvent.setup();
    render(<AppShell scene={<SceneControls rig={rig} />} />);
    await user.click(edit());
    await user.click(cancel());
    expect(edit()).toHaveFocus();
  });

  it('po „Anuluj” → „Odrzuć zmiany” fokus wraca na „Tryb budowy”', async () => {
    const user = userEvent.setup();
    render(<AppShell scene={<SceneControls rig={rig} />} />);
    await user.click(edit());
    act(() => { st().addDraftFixture('case'); });
    await user.click(cancel());
    await user.click(screen.getByRole('button', { name: 'Odrzuć zmiany' }));
    expect(st().build).toBeNull();
    expect(edit()).toHaveFocus();
  });

  it('zakończenie trybu budowy z zewnątrz nie zabiera fokusu z innego miejsca', () => {
    render(<><input aria-label="inne" /><SceneControls rig={rig} /></>);
    act(() => st().enterBuild());
    const other = screen.getByRole('textbox', { name: 'inne' });
    other.focus();
    act(() => st().exitBuild());
    expect(other).toHaveFocus();
  });
});
