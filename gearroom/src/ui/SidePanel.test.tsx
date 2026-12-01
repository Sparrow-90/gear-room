import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { SidePanelContent } from './SidePanel';

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
});

describe('SidePanelContent slot view', () => {
  it('opens the card of the asset assigned to a slot', async () => {
    const user = userEvent.setup();
    const asset = useGearStore.getState().data.assets.find((a) => a.id === 'GR-0001')!;
    expect(useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    useGearStore.getState().select({ kind: 'slot', id: asset.homeSlotId! });
    render(<SidePanelContent />);
    await user.click(screen.getByRole('button', { name: 'Otwórz kartę' }));
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0001' });
    expect(screen.getByRole('region', { name: `Karta ${asset.assetCode}` })).toBeInTheDocument();
  });

  it('has no card button for a slot without an assigned asset', () => {
    const { data } = useGearStore.getState();
    const free = data.slots.find((s) => !data.assets.some((a) => a.homeSlotId === s.id))!;
    useGearStore.getState().select({ kind: 'slot', id: free.id });
    render(<SidePanelContent />);
    expect(screen.getByText('Wolne miejsce')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Otwórz kartę' })).not.toBeInTheDocument();
  });
});
