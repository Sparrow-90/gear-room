import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { slotsFor } from '../domain/fixtureTypes';
import { createShelfSeed } from '../domain/seed';
import type { Fixture } from '../domain/types';
import { errorMessage, useGearStore } from '../store/useGearStore';
import { AssetCard } from './AssetCard';
import { AssetFormDialog } from './AssetFormDialog';
import { toastText, useToastStore } from './toast/toastStore';

const st = () => useGearStore.getState();

const toasts = () => useToastStore.getState().toasts.map(toastText);

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState({ ...useGearStore.getInitialState(), data: createShelfSeed() });
  act(() => st().setCurrentUser('u-admin'));
});

/** Adds a saved cabinet F-B (8 slots) next to the seed shelf. */
function addCabinet() {
  const cabinet: Fixture = { id: 'F-B', type: 'cabinet', prefix: 'B', label: 'SZAFA B', x: 2.5, z: -2.75, rotation: 0 };
  const d = st().data;
  useGearStore.setState({ data: { ...d, fixtures: [...d.fixtures, cabinet], slots: [...d.slots, ...slotsFor(cabinet)], nextFixturePrefix: 'C' } });
}

/** Groups of the select's options; with `enabledOnly`, only the options that are not greyed (groups left empty are dropped). */
const groups = (select: HTMLElement, enabledOnly = true) =>
  [...select.querySelectorAll('optgroup')]
    .map((g) => ({
      label: g.label,
      options: [...g.querySelectorAll('option')].filter((o) => !enabledOnly || !o.disabled).map((o) => o.textContent),
    }))
    .filter((g) => g.options.length > 0);

describe('AssetFormDialog — dodawanie', () => {
  it('NOWY SPRZĘT listuje tylko wolne miejsca, pogrupowane po modułach', () => {
    addCabinet();
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={() => {}} />);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading')).toHaveTextContent('NOWY SPRZĘT');
    expect(groups(within(dialog).getByLabelText('Miejsce'))).toEqual([
      { label: 'REGAŁ A', options: ['A·1·1', 'A·1·2', 'A·2·3', 'A·3·1', 'A·3·2', 'A·3·3'] },
      { label: 'SZAFA B', options: ['B·1·1', 'B·1·2', 'B·2·1', 'B·2·2', 'B·3·1', 'B·3·2', 'B·4·1', 'B·4·2'] },
    ]);
    expect(within(dialog).getByLabelText('Rodzaj')).toHaveDisplayValue('Kamera');
    expect(within(dialog).getAllByRole('option').map((o) => o.textContent)).toContain('Akcesoria');
  });

  it('miejsce zajęte przez lastSlotId zwróconego sprzętu nie jest wolne', async () => {
    expect(await st().checkoutAsset('GR-0001')).toBe(true);
    expect(await st().returnAsset('GR-0001', { condition: 'OK', slotId: 'A-1-1' })).toBe(true);
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={() => {}} />);
    const options = groups(screen.getByLabelText('Miejsce'))[0].options;
    expect(options).not.toContain('A·1·1');
    expect(options).not.toContain('A·2·1');
  });

  it('pusta nazwa trzyma „Dodaj sprzęt” nieaktywny', async () => {
    const user = userEvent.setup();
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={() => {}} />);
    expect(screen.getByLabelText('Nazwa')).toHaveFocus();
    const add = screen.getByRole('button', { name: 'Dodaj sprzęt' });
    expect(add).toBeDisabled();
    await user.type(screen.getByLabelText('Nazwa'), '   ');
    expect(add).toBeDisabled();
    await user.type(screen.getByLabelText('Nazwa'), 'X');
    expect(add).toBeEnabled();
  });

  it('udane dodanie daje GR-0004, zaznacza nowy sprzęt i zgłasza „Dodano sprzęt.”', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={onDone} />);
    await user.type(screen.getByLabelText('Nazwa'), ' Aputure 600d ');
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'light');
    await user.type(screen.getByLabelText('Nr seryjny (opcjonalnie)'), 'SN-1');
    await user.selectOptions(screen.getByLabelText('Miejsce'), 'A-3-2');
    await user.click(screen.getByRole('button', { name: 'Dodaj sprzęt' }));
    const created = st().data.assets.at(-1)!;
    expect(created).toMatchObject({ assetCode: 'GR-0004', name: 'Aputure 600d', category: 'light', serial: 'SN-1', homeSlotId: 'A-3-2' });
    expect(st().selection).toEqual({ kind: 'asset', id: created.id });
    expect(onDone).toHaveBeenCalledWith('Dodano sprzęt.');
    expect(toasts()).toEqual(['Dodano Aputure 600d na A·3·2']);
  });

  it('lista rodzajów ma Mikroport, a karta po dodaniu pokazuje etykietę', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<AssetFormDialog mode="create" onClose={() => {}} onDone={() => {}} />);
    expect(within(screen.getByLabelText('Rodzaj')).getByRole('option', { name: 'Mikroport' })).toHaveValue('wireless');
    await user.type(screen.getByLabelText('Nazwa'), 'Rode Wireless GO');
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'wireless');
    await user.click(screen.getByRole('button', { name: 'Dodaj sprzęt' }));
    expect(st().data.assets.at(-1)).toMatchObject({ name: 'Rode Wireless GO', category: 'wireless' });
    unmount();
    render(<AssetCard assetId={st().data.assets.at(-1)!.id} />);
    expect(screen.getByText('Mikroport')).toBeInTheDocument();
  });

  it('presetSlotId wybiera miejsce', () => {
    render(<AssetFormDialog mode="create" presetSlotId="A-3-3" onClose={() => {}} onDone={() => {}} />);
    expect(screen.getByLabelText('Miejsce')).toHaveValue('A-3-3');
  });

  it('błąd SLOT_OCCUPIED zostawia okienko z alertem i wpisaną nazwą', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={onDone} />);
    await user.type(screen.getByLabelText('Nazwa'), 'Aputure 600d');
    // Another session takes the slot meanwhile: the store rejects the create.
    useGearStore.setState({
      createAsset: () => {
        useGearStore.setState({ lastError: 'SLOT_OCCUPIED' });
        return Promise.resolve(false);
      },
    });
    await user.click(screen.getByRole('button', { name: 'Dodaj sprzęt' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(errorMessage.SLOT_OCCUPIED);
    expect(screen.getByLabelText('Nazwa')).toHaveValue('Aputure 600d');
    expect(onDone).not.toHaveBeenCalled();
    expect(st().data.assets).toHaveLength(3);
  });

  it('nie pokazuje starego błędu ze store przy otwarciu', () => {
    useGearStore.setState({ lastError: 'NOT_ADMIN' });
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={() => {}} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('bez wolnych miejsc pokazuje komunikat i blokuje dodawanie', async () => {
    const user = userEvent.setup();
    const d = st().data;
    useGearStore.setState({
      data: {
        ...d,
        assets: d.slots.map((s, i) => ({
          id: `X${i}`, assetCode: `GR-${String(i + 1).padStart(4, '0')}`, name: `X${i}`, category: 'camera' as const,
          homeSlotId: s.id, lastSlotId: s.id, status: 'AVAILABLE' as const, version: 1,
        })),
      },
    });
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={() => {}} />);
    expect(screen.getByText('Brak wolnego miejsca dla tej kategorii. Dodaj moduł w trybie budowy.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Nazwa'), 'Y');
    expect(screen.getByRole('button', { name: 'Dodaj sprzęt' })).toBeDisabled();
  });

  it('Escape i Anuluj wołają onClose', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<AssetFormDialog mode="create" onClose={onClose} onDone={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    screen.getByRole('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('mode null nic nie renderuje', () => {
    render(<AssetFormDialog mode={null} onClose={() => {}} onDone={() => {}} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

/** Adds a saved hanger F-H (6 hooks) on the back wall. */
function addHanger() {
  const hanger: Fixture = { id: 'F-H', type: 'hanger', prefix: 'H', label: 'WIESZAK H', x: 1.25, z: -2.85, rotation: 0 };
  const d = st().data;
  useGearStore.setState({ data: { ...d, fixtures: [...d.fixtures, hanger], slots: [...d.slots, ...slotsFor(hanger)], nextFixturePrefix: 'I' } });
}

describe('AssetFormDialog — rodzaj miejsca', () => {
  it('kamera nie widzi haczyków; po wyborze „Statyw oświetleniowy” lista tylko z wieszaka i wybrany pierwszy haczyk', async () => {
    const user = userEvent.setup();
    addHanger();
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={() => {}} />);
    const slot = screen.getByLabelText('Miejsce');
    expect(groups(slot).map((g) => g.label)).toEqual(['REGAŁ A']);
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'light_stand');
    expect(groups(slot)).toEqual([{ label: 'WIESZAK H', options: ['H·1·1', 'H·1·2', 'H·1·3', 'H·1·4', 'H·1·5', 'H·1·6'] }]);
    expect(slot).toHaveValue('H-1-1');
    await user.selectOptions(slot, 'H-1-3');
    // Back to a shelf category: the hook no longer fits, the first free shelf slot is chosen.
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'camera');
    expect(slot).toHaveValue('A-1-1');
  });

  it('otwarty z wolnego haczyka: rodzaj „Statyw oświetleniowy” i ten haczyk', () => {
    addHanger();
    render(<AssetFormDialog mode="create" presetSlotId="H-1-4" onClose={() => {}} onDone={() => {}} />);
    expect(screen.getByLabelText('Rodzaj')).toHaveValue('light_stand');
    expect(screen.getByLabelText('Miejsce')).toHaveValue('H-1-4');
  });

  it('dodaje statyw oświetleniowy na haczyk', async () => {
    const user = userEvent.setup();
    addHanger();
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={() => {}} />);
    await user.type(screen.getByLabelText('Nazwa'), 'Manfrotto 1004');
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'light_stand');
    await user.selectOptions(screen.getByLabelText('Miejsce'), 'H-1-2');
    await user.click(screen.getByRole('button', { name: 'Dodaj sprzęt' }));
    expect(st().data.assets.at(-1)).toMatchObject({ category: 'light_stand', homeSlotId: 'H-1-2' });
  });

  it('statyw oświetleniowy bez wolnego haczyka i boxa: komunikat o boxie i zablokowany zapis', async () => {
    const user = userEvent.setup();
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={() => {}} />);
    await user.type(screen.getByLabelText('Nazwa'), 'Manfrotto 1004');
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'light_stand');
    expect(screen.getByText('Brak wolnego miejsca dla tej kategorii. Dodaj box w trybie budowy.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dodaj sprzęt' })).toBeDisabled();
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'camera');
    expect(screen.queryByText(/Brak wolnego miejsca/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dodaj sprzęt' })).toBeEnabled();
  });

  it('kamera, gdy wolne są tylko haczyki: ogólny komunikat i zablokowany zapis', async () => {
    const user = userEvent.setup();
    addHanger();
    const d = st().data;
    const shelfSlots = d.slots.filter((s) => s.fixtureId === 'F-A');
    useGearStore.setState({
      data: {
        ...d,
        assets: shelfSlots.map((s, i) => ({
          id: `X${i}`, assetCode: `GR-${String(i + 1).padStart(4, '0')}`, name: `X${i}`, category: 'camera' as const,
          homeSlotId: s.id, lastSlotId: s.id, status: 'AVAILABLE' as const, version: 1,
        })),
      },
    });
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={() => {}} />);
    await user.type(screen.getByLabelText('Nazwa'), 'Y');
    expect(screen.getByText('Brak wolnego miejsca dla tej kategorii. Dodaj moduł w trybie budowy.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dodaj sprzęt' })).toBeDisabled();
  });

  it('edycja: zmiana kategorii na statyw przenosi wybór na haczyk i zapisuje', async () => {
    const user = userEvent.setup();
    addHanger();
    render(<AssetFormDialog mode="edit" assetId="GR-0001" onClose={() => {}} onDone={() => {}} />);
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'light_stand');
    expect(screen.getByLabelText('Miejsce')).toHaveValue('H-1-1');
    await user.click(screen.getByRole('button', { name: 'Zapisz zmiany' }));
    expect(st().data.assets[0]).toMatchObject({ category: 'light_stand', homeSlotId: 'H-1-1' });
  });
});

/** Adds a saved stand box F-B (two rows of four compartments) in the back right corner. */
function addBox() {
  const box: Fixture = { id: 'F-B', type: 'stand_box', prefix: 'B', label: 'BOX B', x: 3.5, z: 2.75, rotation: 0 };
  const d = st().data;
  useGearStore.setState({ data: { ...d, fixtures: [...d.fixtures, box], slots: [...d.slots, ...slotsFor(box)], nextFixturePrefix: 'C' } });
}

const disabledOf = (select: HTMLElement) => [...select.querySelectorAll('option')].filter((o) => o.disabled).map((o) => o.textContent);
const enabledOf = (select: HTMLElement) => [...select.querySelectorAll('option')].filter((o) => !o.disabled).map((o) => o.textContent);

describe('AssetFormDialog — box na statywy (wyszarzanie)', () => {
  it('otwarty z przegródki boxa: kategorie inne niż statyw i statyw oświetleniowy są wyszarzone, domyślnie „Statyw”', () => {
    addBox();
    render(<AssetFormDialog mode="create" presetSlotId="B-1-2" onClose={() => {}} onDone={() => {}} />);
    const category = screen.getByLabelText('Rodzaj');
    expect(category).toHaveValue('tripod');
    expect(enabledOf(category)).toEqual(['Statyw oświetleniowy', 'Statyw']);
    expect(disabledOf(category)).toContain('Kamera');
    expect(screen.getByLabelText('Miejsce')).toHaveValue('B-1-2');
  });

  it('kategoria „Statyw”: półki wyszarzone, przegródki boxa aktywne i wybrana pierwsza; „Kamera” odwraca to i wybór wraca na półkę', async () => {
    const user = userEvent.setup();
    addBox();
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={() => {}} />);
    const slot = screen.getByLabelText('Miejsce');
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'tripod');
    expect(disabledOf(slot)).toContain('A·1·1');
    expect(disabledOf(slot)).not.toContain('B·1·1');
    expect(enabledOf(slot)).toEqual(['B·1·1', 'B·1·2', 'B·1·3', 'B·1·4', 'B·2·1', 'B·2·2', 'B·2·3', 'B·2·4']);
    expect(slot).toHaveValue('B-1-1');
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'camera');
    expect(disabledOf(slot)).toContain('B·1·1');
    expect(disabledOf(slot)).not.toContain('A·1·1');
    expect(slot).toHaveValue('A-1-1');
  });

  it('edycja: kategoria, dla której nie ma żadnego wolnego miejsca, jest wyszarzona', () => {
    render(<AssetFormDialog mode="edit" assetId="GR-0001" onClose={() => {}} onDone={() => {}} />);
    const category = screen.getByLabelText('Rodzaj');
    expect(disabledOf(category)).toEqual(expect.arrayContaining(['Statyw', 'Statyw oświetleniowy']));
    expect(enabledOf(category)).toContain('Kamera');
  });

  it('edycja statywu w boxie: zmiana na statyw oświetleniowy zostaje w boxie i zapisuje', async () => {
    const user = userEvent.setup();
    addBox();
    const d = st().data;
    useGearStore.setState({ data: { ...d, assets: [...d.assets, { id: 'GR-0004', assetCode: 'GR-0004', name: 'Manfrotto 055', category: 'tripod', homeSlotId: 'B-1-1', lastSlotId: 'B-1-1', status: 'AVAILABLE', version: 1 }] } });
    render(<AssetFormDialog mode="edit" assetId="GR-0004" onClose={() => {}} onDone={() => {}} />);
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'light_stand');
    expect(screen.getByLabelText('Miejsce')).toHaveValue('B-1-1');
    await user.click(screen.getByRole('button', { name: 'Zapisz zmiany' }));
    expect(st().data.assets.find((a) => a.id === 'GR-0004')).toMatchObject({ category: 'light_stand', homeSlotId: 'B-1-1' });
  });

  it('edycja: statyw zostawiony na półce (legacy) da się przemianować bez zmiany miejsca i rodzaju', async () => {
    const user = userEvent.setup();
    const d = st().data;
    useGearStore.setState({ data: { ...d, assets: [...d.assets, { id: 'GR-0004', assetCode: 'GR-0004', name: 'Manfrotto 055', category: 'tripod', homeSlotId: 'A-1-2', lastSlotId: 'A-1-2', status: 'AVAILABLE', version: 1 }] } });
    render(<AssetFormDialog mode="edit" assetId="GR-0004" onClose={() => {}} onDone={() => {}} />);
    expect(enabledOf(screen.getByLabelText('Rodzaj'))).toContain('Statyw');
    expect(screen.getByLabelText('Miejsce')).toHaveValue('A-1-2');
    const name = screen.getByLabelText('Nazwa');
    await user.clear(name);
    await user.type(name, 'Manfrotto 190');
    const save = screen.getByRole('button', { name: 'Zapisz zmiany' });
    expect(save).toBeEnabled();
    await user.click(save);
    expect(st().data.assets.find((a) => a.id === 'GR-0004')).toMatchObject({ name: 'Manfrotto 190', category: 'tripod', homeSlotId: 'A-1-2' });
  });

  it('statyw przy pełnym boxie: komunikat „Dodaj box w trybie budowy.”', async () => {
    const user = userEvent.setup();
    addBox();
    const d = st().data;
    const boxSlots = d.slots.filter((s) => s.fixtureId === 'F-B');
    useGearStore.setState({
      data: {
        ...d,
        assets: boxSlots.map((s, i) => ({
          id: `T${i}`, assetCode: `GR-${String(i + 10).padStart(4, '0')}`, name: `T${i}`, category: 'tripod' as const,
          homeSlotId: s.id, lastSlotId: s.id, status: 'AVAILABLE' as const, version: 1,
        })),
      },
    });
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={() => {}} />);
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'tripod');
    expect(screen.getByText(/Dodaj box w trybie budowy\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dodaj sprzęt' })).toBeDisabled();
  });
});

describe('AssetFormDialog — kabel i tablica', () => {
  it('kabel: lista miejsc zawiera kołki tablicy i półki', async () => {
    const user = userEvent.setup();
    const peg: Fixture = { id: 'F-P', type: 'pegboard', prefix: 'P', label: 'TABLICA P', x: 0.6, z: -2.9, rotation: 0 };
    const d = st().data;
    useGearStore.setState({ data: { ...d, fixtures: [...d.fixtures, peg], slots: [...d.slots, ...slotsFor(peg)], nextFixturePrefix: 'Q' } });
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={() => {}} />);
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'cable');
    expect(groups(screen.getByLabelText('Miejsce')).map((g) => g.label)).toEqual(['REGAŁ A', 'TABLICA P']);
  });

  it('statyw bez boxa: komunikat „Dodaj box”; kabel: bez komunikatu', async () => {
    const user = userEvent.setup();
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={() => {}} />);
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'light_stand');
    expect(screen.getByText(/Dodaj box w trybie budowy/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'cable');
    expect(screen.queryByText(/Dodaj box/)).not.toBeInTheDocument();
  });
});

describe('AssetFormDialog — edycja', () => {
  it('EDYCJA SPRZĘTU wypełnia pola; lista miejsc zawiera obecne miejsce', () => {
    render(<AssetFormDialog mode="edit" assetId="GR-0001" onClose={() => {}} onDone={() => {}} />);
    expect(screen.getByRole('heading')).toHaveTextContent('EDYCJA SPRZĘTU');
    expect(screen.getByLabelText('Nazwa')).toHaveValue('Sony FX3');
    expect(screen.getByLabelText('Rodzaj')).toHaveValue('camera');
    expect(screen.getByLabelText('Miejsce')).toHaveValue('A-2-1');
    const options = groups(screen.getByLabelText('Miejsce'))[0].options;
    expect(options).toContain('A·2·1');
    expect(options).not.toContain('A·2·2');
  });

  it('„Zapisz zmiany” zapisuje rodzaj i miejsce, zgłasza „Zapisano zmiany.”', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(<AssetFormDialog mode="edit" assetId="GR-0001" onClose={() => {}} onDone={onDone} />);
    await user.selectOptions(screen.getByLabelText('Rodzaj'), 'microphone');
    await user.selectOptions(screen.getByLabelText('Miejsce'), 'A-3-1');
    await user.click(screen.getByRole('button', { name: 'Zapisz zmiany' }));
    expect(st().data.assets[0]).toMatchObject({ category: 'microphone', homeSlotId: 'A-3-1', lastSlotId: 'A-3-1' });
    expect(onDone).toHaveBeenCalledWith('Zapisano zmiany.');
    expect(toasts()).toEqual(['Zapisano zmiany: Sony FX3']);
  });
});

describe('AssetFormDialog — akcja asynchroniczna (online)', () => {
  function pending() {
    let resolve!: (ok: boolean) => void;
    const promise = new Promise<boolean>((r) => { resolve = r; });
    return { promise, resolve };
  }

  it('w trakcie zapisu przyciski są nieaktywne; brak sieci zostawia okno z tekstem i wpisaną nazwą', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    const call = pending();
    useGearStore.setState({ createAsset: () => call.promise });
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={onDone} />);
    await user.type(screen.getByLabelText('Nazwa'), 'Aputure 600d');
    await user.click(screen.getByRole('button', { name: 'Dodaj sprzęt' }));
    expect(screen.getByRole('button', { name: 'Dodaj sprzęt' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Anuluj' })).toBeDisabled();
    await act(async () => {
      useGearStore.setState({ lastError: 'NETWORK' });
      call.resolve(false);
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Brak połączenia z serwerem. Spróbuj ponownie.');
    expect(screen.getByLabelText('Nazwa')).toHaveValue('Aputure 600d');
    expect(screen.getByRole('button', { name: 'Dodaj sprzęt' })).toBeEnabled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('w trybie online nagłówek nie liczy kodu lokalnie', () => {
    useGearStore.setState({ mode: 'online' });
    render(<AssetFormDialog mode="create" onClose={() => {}} onDone={() => {}} />);
    expect(screen.queryByText('GR-0004')).not.toBeInTheDocument();
  });
});
