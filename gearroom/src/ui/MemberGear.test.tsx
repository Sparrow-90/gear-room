import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoanHistoryEntry } from '../data/loadMemberHistory';
import { useGearStore } from '../store/useGearStore';

const h = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('../data/loadMemberHistory', async (orig) => ({
  ...(await orig<typeof import('../data/loadMemberHistory')>()),
  loadMemberHistory: h.load,
}));

import { MemberGear } from './MemberGear';

const LOAN = { assetId: 'GR-0001', name: 'Sony FX3', assetCode: 'GR-0001', since: '2026-12-01T12:00:00.000Z' };
const done: LoanHistoryEntry = {
  id: 'l1', assetName: 'Sony FX3', assetCode: 'GR-0001',
  checkedOutAt: '2026-11-20T12:00:00.000Z', returnedAt: '2026-11-25T12:00:00.000Z',
};
const open: LoanHistoryEntry = { id: 'l2', assetName: 'Lampa', assetCode: 'GR-0002', checkedOutAt: '2026-12-01T12:00:00.000Z' };
const entries = (n: number): LoanHistoryEntry[] => Array.from({ length: n }, (_, i) => ({ ...done, id: `e${i}` }));
const okRes = (e: LoanHistoryEntry[]) => ({ ok: true as const, entries: e });
const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
};
const toggle = () => screen.getByRole('button', { name: 'Historia pobrań' });

beforeEach(() => {
  h.load.mockReset();
  useGearStore.setState(useGearStore.getInitialState());
  useGearStore.setState({ mode: 'online', workspaceId: 'ws-1', currentUserId: 'u-me' });
});

describe('MemberGear', () => {
  it('shows the caption with the count, or the empty text', () => {
    const { rerender } = render(<MemberGear userId="u-1" loans={[LOAN]} />);
    expect(screen.getByText('Pobrany sprzęt (1)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sony FX3 · GR-0001 · od 01.12' })).toBeInTheDocument();
    rerender(<MemberGear userId="u-1" loans={[]} />);
    expect(screen.getByText('Brak pobranego sprzętu')).toBeInTheDocument();
    expect(screen.queryByText('—')).not.toBeInTheDocument();
  });

  it('expands, loads, shows both entry formats and toggles aria-expanded', async () => {
    h.load.mockResolvedValue(okRes([done, open]));
    const user = userEvent.setup();
    render(<MemberGear userId="u-1" loans={[]} />);
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle());
    expect(h.load).toHaveBeenCalledWith('ws-1', 'u-1');
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByText('Sony FX3 · GR-0001 · 20.11.2026 → 25.11.2026')).toBeInTheDocument();
    expect(screen.getByText('Lampa · GR-0002 · od 01.12.2026 (w użyciu)')).toBeInTheDocument();
    expect(screen.queryByText('Pokazano 20 ostatnich.')).not.toBeInTheDocument();
    await user.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Lampa · GR-0002 · od 01.12.2026 (w użyciu)')).not.toBeInTheDocument();
  });

  it('shows a loading status, then the limit note for 20 entries; reloads on each expand', async () => {
    const d = deferred<ReturnType<typeof okRes>>();
    h.load.mockReturnValueOnce(d.promise);
    const user = userEvent.setup();
    render(<MemberGear userId="u-1" loans={[]} />);
    await user.click(toggle());
    expect(screen.getByRole('status')).toHaveTextContent('Wczytywanie…');
    await act(async () => d.resolve(okRes(entries(20))));
    expect(screen.getByText('Pokazano 20 ostatnich.')).toBeInTheDocument();
    await user.click(toggle());
    h.load.mockResolvedValueOnce(okRes([open]));
    await user.click(toggle());
    expect(h.load).toHaveBeenCalledTimes(2);
    expect(await screen.findByText('Lampa · GR-0002 · od 01.12.2026 (w użyciu)')).toBeInTheDocument();
  });

  it('shows the empty history text', async () => {
    h.load.mockResolvedValue(okRes([]));
    await userEvent.setup().click((render(<MemberGear userId="u-1" loans={[]} />), toggle()));
    expect(await screen.findByText('Brak pobrań.')).toBeInTheDocument();
  });

  it('shows an error with a retry that loads again', async () => {
    h.load.mockResolvedValueOnce({ ok: false, error: 'NETWORK' });
    const user = userEvent.setup();
    render(<MemberGear userId="u-1" loans={[]} />);
    await user.click(toggle());
    expect(await screen.findByText('Nie udało się wczytać historii.')).toBeInTheDocument();
    h.load.mockResolvedValueOnce(okRes([done]));
    await user.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(await screen.findByText('Sony FX3 · GR-0001 · 20.11.2026 → 25.11.2026')).toBeInTheDocument();
    expect(screen.queryByText('Nie udało się wczytać historii.')).not.toBeInTheDocument();
  });

  it('collapse + re-expand while loading: only the latest response shows, whatever the arrival order', async () => {
    const a = deferred<ReturnType<typeof okRes>>();
    const b = deferred<ReturnType<typeof okRes>>();
    h.load.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    const user = userEvent.setup();
    render(<MemberGear userId="u-1" loans={[]} />);
    await user.click(toggle());
    await user.click(toggle());
    await user.click(toggle());
    await act(async () => b.resolve(okRes([open])));
    await act(async () => a.resolve(okRes([done])));
    expect(screen.getByText('Lampa · GR-0002 · od 01.12.2026 (w użyciu)')).toBeInTheDocument();
    expect(screen.queryByText('Sony FX3 · GR-0001 · 20.11.2026 → 25.11.2026')).not.toBeInTheDocument();
  });

  it('collapse while loading: a late response does not reopen or show anything', async () => {
    const a = deferred<ReturnType<typeof okRes>>();
    h.load.mockReturnValueOnce(a.promise);
    const user = userEvent.setup();
    render(<MemberGear userId="u-1" loans={[]} />);
    await user.click(toggle());
    await user.click(toggle());
    await act(async () => a.resolve(okRes([done])));
    expect(screen.queryByText('Sony FX3 · GR-0001 · 20.11.2026 → 25.11.2026')).not.toBeInTheDocument();
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps the retry button (and its focus) while retrying', async () => {
    const d = deferred<ReturnType<typeof okRes>>();
    h.load.mockResolvedValueOnce({ ok: false, error: 'NETWORK' }).mockReturnValueOnce(d.promise);
    const user = userEvent.setup();
    render(<MemberGear userId="u-1" loans={[]} />);
    await user.click(toggle());
    const retry = await screen.findByRole('button', { name: 'Spróbuj ponownie' });
    await user.click(retry);
    expect(screen.getByRole('status')).toHaveTextContent('Wczytywanie…');
    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBe(retry);
    expect(retry).toHaveFocus();
    await act(async () => d.resolve(okRes([done])));
    expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).not.toBeInTheDocument();
  });

  it('shows a fallback for an entry whose asset is unknown', async () => {
    h.load.mockResolvedValue(okRes([{ ...done, assetName: '', assetCode: '' }]));
    const user = userEvent.setup();
    render(<MemberGear userId="u-1" loans={[]} />);
    await user.click(toggle());
    expect(await screen.findByText('— · — · 20.11.2026 → 25.11.2026')).toBeInTheDocument();
  });

  it('ignores a response of the previous account after an account switch', async () => {
    const d = deferred<ReturnType<typeof okRes>>();
    h.load.mockReturnValueOnce(d.promise);
    const user = userEvent.setup();
    render(<MemberGear userId="u-1" loans={[]} />);
    await user.click(toggle());
    act(() => { useGearStore.setState({ currentUserId: 'u-other', workspaceId: 'ws-2' }); });
    await act(async () => d.resolve(okRes([done])));
    expect(screen.queryByText('Sony FX3 · GR-0001 · 20.11.2026 → 25.11.2026')).not.toBeInTheDocument();
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-expanded', 'false'));
  });

  it('ignores a response for a previous person when the row switches to another userId', async () => {
    const d = deferred<ReturnType<typeof okRes>>();
    h.load.mockReturnValueOnce(d.promise);
    const user = userEvent.setup();
    const { rerender } = render(<MemberGear userId="u-1" loans={[]} />);
    await user.click(toggle());
    rerender(<MemberGear userId="u-2" loans={[]} />);
    await act(async () => d.resolve(okRes([done])));
    expect(screen.queryByText('Sony FX3 · GR-0001 · 20.11.2026 → 25.11.2026')).not.toBeInTheDocument();
  });
});
