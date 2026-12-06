import { createShelfSeed } from '../domain/seed';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { BuildPanel } from './BuildPanel';
import { BuildToolbar } from './BuildToolbar';

const st = () => useGearStore.getState();

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState({ ...useGearStore.getInitialState(), data: createShelfSeed() });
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
  it('dla wieszaka przycisk i klawisz R przenoszą go na drugą ścianę', async () => {
    act(() => {
      st().addDraftFixture('hanger');
    });
    const user = userEvent.setup();
    render(<BuildPanel />);
    expect(screen.queryByRole('button', { name: 'Obróć o 90°' })).not.toBeInTheDocument();
    expect(screen.getByText(/Klawisz R przenosi na drugą ścianę/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Przenieś na drugą ścianę' }));
    expect(draft('F-B')).toMatchObject({ rotation: 90, z: -2.25 });
    await user.keyboard('r');
    expect(draft('F-B')).toMatchObject({ rotation: 0, x: -3.25 });
  });

  it('dla tablicy przycisk przenosi ją na drugą ścianę', () => {
    act(() => {
      st().addDraftFixture('pegboard');
    });
    render(<BuildPanel />);
    expect(screen.getByRole('button', { name: 'Przenieś na drugą ścianę' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Obróć o 90°' })).not.toBeInTheDocument();
  });

  it('dla mebla podłogowego zostaje „Obróć o 90°”', () => {
    act(() => {
      st().addDraftFixture('cabinet');
    });
    render(<BuildPanel />);
    expect(screen.getByRole('button', { name: 'Obróć o 90°' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Przenieś na drugą ścianę' })).not.toBeInTheDocument();
    expect(screen.getByText(/Klawisz R obraca/)).toBeInTheDocument();
  });
});

describe('BuildToolbar', () => {
  it('biblioteka ma wieszak; dodany wisi na tylnej ścianie, a bez miejsca — komunikat', async () => {
    const user = userEvent.setup();
    render(<BuildToolbar />);
    await user.click(screen.getByRole('button', { name: 'Wieszak' }));
    expect(draft('F-B')).toMatchObject({ type: 'hanger', rotation: 0, x: -3.25 });
    act(() => {
      while (st().addDraftFixture('hanger'));
    });
    await user.click(screen.getByRole('button', { name: 'Wieszak' }));
    expect(screen.getByRole('status')).toHaveTextContent('Brak wolnego miejsca w pokoju');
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

  // ↑ moves away from the camera and → to the screen right in every view quarter (the step turns with the view).
  it.each([
    [0, { up: [0, -0.5], right: [0.5, 0] }],
    [1, { up: [-0.5, 0], right: [0, -0.5] }],
    [2, { up: [0, 0.5], right: [-0.5, 0] }],
    [3, { up: [0.5, 0], right: [0, 0.5] }],
  ] as const)('ćwiartka %i: strzałki przesuwają względem obróconego widoku', async (q, { up, right }) => {
    act(() => {
      useGearStore.setState({ viewQuarter: q });
      st().moveDraftFixture('F-A', 0, 0);
      st().selectDraftFixture('F-A');
    });
    const user = userEvent.setup();
    render(<BuildPanel />);
    const start = { x: draft('F-A').x, z: draft('F-A').z };
    await user.keyboard('{ArrowUp}');
    expect(draft('F-A').x - start.x).toBeCloseTo(up[0]);
    expect(draft('F-A').z - start.z).toBeCloseTo(up[1]);
    const mid = { x: draft('F-A').x, z: draft('F-A').z };
    await user.keyboard('{ArrowRight}');
    expect(draft('F-A').x - mid.x).toBeCloseTo(right[0]);
    expect(draft('F-A').z - mid.z).toBeCloseTo(right[1]);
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
