import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { BuildPanel } from './BuildPanel';
import { BuildToolbar } from './BuildToolbar';

const st = () => useGearStore.getState();

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
  act(() => {
    st().setCurrentUser('u-admin');
    st().enterBuild();
  });
});

const draft = (id: string) => st().build!.draft.find((f) => f.id === id)!;

describe('BuildPanel', () => {
  it('bez wyboru pokazuje wskazówkę', () => {
    render(<BuildPanel />);
    expect(screen.getByText(/Kliknij moduł/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Nazwa')).not.toBeInTheDocument();
  });

  it('zmiana nazwy aktualizuje draft', async () => {
    act(() => st().selectDraftFixture('F-A'));
    const user = userEvent.setup();
    render(<BuildPanel />);
    const field = screen.getByLabelText('Nazwa');
    await user.clear(field);
    await user.type(field, 'Regał główny');
    expect(draft('F-A').label).toBe('Regał główny');
    expect(st().build!.dirty).toBe(true);
  });

  it('„Obróć o 90°” obraca wybrany moduł', async () => {
    act(() => {
      st().addDraftFixture('cabinet');
    });
    const user = userEvent.setup();
    render(<BuildPanel />);
    await user.click(screen.getByRole('button', { name: 'Obróć o 90°' }));
    expect(draft('F-B').rotation).toBe(90);
  });

  it('klawisz R obraca, ale nie w polu tekstowym', async () => {
    act(() => {
      st().addDraftFixture('cabinet');
    });
    const user = userEvent.setup();
    render(<BuildPanel />);
    await user.keyboard('r');
    expect(draft('F-B').rotation).toBe(90);
    await user.click(screen.getByLabelText('Nazwa'));
    await user.keyboard('r');
    expect(draft('F-B').rotation).toBe(90);
    expect(draft('F-B').label).toBe('Szafa Br');
  });

  it('problem układu jest komunikatem role=alert', () => {
    act(() => {
      st().addDraftFixture('cabinet');
      st().moveDraftFixture('F-B', -1, -2.75);
    });
    render(<BuildPanel />);
    expect(screen.getByRole('alert')).toHaveTextContent('REGAŁ A nachodzi na Szafa B');
  });

  it('usunięcie modułu ze sprzętem pokazuje blokadę na liście problemów', async () => {
    act(() => st().selectDraftFixture('F-A'));
    const user = userEvent.setup();
    render(<BuildPanel />);
    await user.click(screen.getByRole('button', { name: 'Usuń moduł' }));
    expect(st().build!.draft.some((f) => f.id === 'F-A')).toBe(false);
    expect(screen.getByRole('alert')).toHaveTextContent('Nie można usunąć REGAŁ A');
  });
});

describe('BuildToolbar', () => {
  it('Zapisz układ jest nieaktywny bez zmian i przy problemach', async () => {
    const user = userEvent.setup();
    render(<BuildToolbar />);
    const save = screen.getByRole('button', { name: 'Zapisz układ' });
    expect(save).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Szafa' }));
    expect(save).toBeEnabled();
    act(() => st().moveDraftFixture('F-B', -1, -2.75));
    expect(save).toBeDisabled();
  });

  it('Zapisz układ zapisuje i wychodzi z trybu budowy', async () => {
    const user = userEvent.setup();
    render(<BuildToolbar />);
    await user.click(screen.getByRole('button', { name: 'Walizka' }));
    await user.click(screen.getByRole('button', { name: 'Zapisz układ' }));
    expect(st().build).toBeNull();
    expect(st().data.fixtures.map((f) => f.id)).toEqual(['F-A', 'F-B']);
  });

  it('konflikt wersji pokazuje komunikat i zostawia draft', async () => {
    const user = userEvent.setup();
    render(<BuildToolbar />);
    await user.click(screen.getByRole('button', { name: 'Walizka' }));
    act(() => useGearStore.setState((s) => ({ build: { ...s.build!, baseVersion: 0 } })));
    await user.click(screen.getByRole('button', { name: 'Zapisz układ' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Układ zmienił się w międzyczasie. Wyjdź z trybu budowy i wejdź ponownie.');
    expect(st().build!.draft).toHaveLength(2);
  });

  it('brak miejsca daje komunikat', async () => {
    const user = userEvent.setup();
    render(<BuildToolbar />);
    act(() => {
      while (st().addDraftFixture('table'));
    });
    await user.click(screen.getByRole('button', { name: 'Stół' }));
    expect(screen.getByRole('status')).toHaveTextContent('Brak wolnego miejsca w pokoju');
  });

  it('komunikat o braku miejsca znika, gdy draft się zmieni', async () => {
    const user = userEvent.setup();
    render(<BuildToolbar />);
    act(() => {
      while (st().addDraftFixture('table'));
    });
    await user.click(screen.getByRole('button', { name: 'Stół' }));
    expect(screen.getByRole('status')).toHaveTextContent('Brak wolnego miejsca w pokoju');
    act(() => st().removeDraftFixture(st().build!.draft.at(-1)!.id));
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('Anuluj odrzuca draft', async () => {
    const user = userEvent.setup();
    render(<BuildToolbar />);
    await user.click(screen.getByRole('button', { name: 'Stół' }));
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(st().build).toBeNull();
    expect(st().data.fixtures).toHaveLength(1);
  });

  it('bez wyboru wymienia moduły draftu jako przyciski; klik wybiera moduł', async () => {
    act(() => {
      st().addDraftFixture('cabinet');
      st().selectDraftFixture(null);
    });
    const user = userEvent.setup();
    render(<BuildPanel />);
    const list = screen.getByRole('list', { name: 'Moduły w układzie' });
    expect(list).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Szafa B' }));
    expect(st().build!.selectedId).toBe('F-B');
    expect(screen.getByLabelText('Nazwa')).toHaveValue('Szafa B');
  });

  it('wybór z listy klawiaturą, potem strzałki przesuwają o 0,5 m', async () => {
    const user = userEvent.setup();
    render(<BuildPanel />);
    screen.getByRole('button', { name: 'REGAŁ A' }).focus();
    await user.keyboard('{Enter}');
    expect(st().build!.selectedId).toBe('F-A');
    // F-A starts at x -1, z -2.75.
    await user.keyboard('{ArrowRight}');
    expect(draft('F-A')).toMatchObject({ x: -0.5, z: -2.75 });
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(draft('F-A')).toMatchObject({ x: -0.5, z: -1.75 });
    await user.keyboard('{ArrowLeft}{ArrowUp}');
    expect(draft('F-A')).toMatchObject({ x: -1, z: -2.25 });
    expect(st().build!.dirty).toBe(true);
  });

  it('strzałki nie działają w polu tekstowym, z modyfikatorem ani przy otwartym oknie', async () => {
    act(() => st().selectDraftFixture('F-A'));
    const user = userEvent.setup();
    render(<BuildPanel />);
    await user.click(screen.getByLabelText('Nazwa'));
    await user.keyboard('{ArrowRight}');
    expect(draft('F-A').x).toBe(-1);
    (document.activeElement as HTMLElement).blur();
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await user.keyboard('{Control>}{ArrowRight}{/Control}');
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
    await user.keyboard('{Meta>}{ArrowRight}{/Meta}');
    expect(draft('F-A').x).toBe(-1);
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.append(dialog);
    await user.keyboard('{ArrowRight}');
    dialog.remove();
    expect(draft('F-A').x).toBe(-1);
    await user.keyboard('{ArrowRight}');
    expect(draft('F-A').x).toBe(-0.5);
  });
});

describe('BuildToolbar — zapis asynchroniczny (online)', () => {
  function pending() {
    let resolve!: (ok: boolean) => void;
    const promise = new Promise<boolean>((r) => { resolve = r; });
    return { promise, resolve };
  }

  it('Zapisz układ jest nieaktywny w trakcie zapisu; błąd sieci zostawia draft i komunikat', async () => {
    const user = userEvent.setup();
    const call = pending();
    useGearStore.setState({ saveBuild: () => call.promise });
    render(<BuildToolbar />);
    await user.click(screen.getByRole('button', { name: 'Walizka' }));
    await user.click(screen.getByRole('button', { name: 'Zapisz układ' }));
    expect(screen.getByRole('button', { name: 'Zapisz układ' })).toBeDisabled();
    await act(async () => {
      useGearStore.setState({ lastError: 'NETWORK' });
      call.resolve(false);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Brak połączenia z serwerem. Spróbuj ponownie.');
    expect(st().build!.draft).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Zapisz układ' })).toBeEnabled();
  });

  it('INVALID_LAYOUT z serwera pokazuje problemy z layoutIssueMessage', async () => {
    const user = userEvent.setup();
    useGearStore.setState({
      saveBuild: () => {
        useGearStore.setState({ lastError: 'INVALID_LAYOUT', layoutIssues: [{ code: 'OUT_OF_ROOM', fixtureId: 'F-A' }] });
        return Promise.resolve(false);
      },
    });
    render(<BuildToolbar />);
    await user.click(screen.getByRole('button', { name: 'Walizka' }));
    await user.click(screen.getByRole('button', { name: 'Zapisz układ' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Układ ma błędy. Popraw je przed zapisem.');
    expect(screen.getByRole('alert')).toHaveTextContent('REGAŁ A wychodzi poza pokój');
  });
});

describe('BuildToolbar — operationId zapisu', () => {
  it('po NETWORK ponowienie bez zmian używa tego samego operationId; zmiana draftu daje nowy', async () => {
    const user = userEvent.setup();
    const ops: (string | undefined)[] = [];
    useGearStore.setState({
      saveBuild: (op) => {
        ops.push(op);
        useGearStore.setState({ lastError: 'NETWORK' });
        return Promise.resolve(false);
      },
    });
    render(<BuildToolbar />);
    await user.click(screen.getByRole('button', { name: 'Walizka' }));
    await user.click(screen.getByRole('button', { name: 'Zapisz układ' }));
    await user.click(screen.getByRole('button', { name: 'Zapisz układ' }));
    expect(ops).toHaveLength(2);
    expect(ops[1]).toBe(ops[0]);
    act(() => st().rotateDraftFixture('F-B'));
    await user.click(screen.getByRole('button', { name: 'Zapisz układ' }));
    expect(ops[2]).not.toBe(ops[1]);
  });
});
