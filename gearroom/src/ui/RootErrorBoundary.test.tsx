import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RootErrorBoundary } from './RootErrorBoundary';

function Boom(): never {
  throw new Error('boom');
}

describe('RootErrorBoundary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('bez błędu renderuje dzieci', () => {
    render(<RootErrorBoundary><p>Aplikacja</p></RootErrorBoundary>);
    expect(screen.getByText('Aplikacja')).toBeInTheDocument();
  });

  it('błąd pokazuje komunikat, loguje go, a przycisk czyści dane demo i odświeża', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const reload = vi.fn();
    localStorage.setItem('gearroom-poc', '{"broken":true}');
    localStorage.setItem('other-key', 'keep');
    render(<RootErrorBoundary reload={reload}><Boom /></RootErrorBoundary>);

    expect(screen.getByRole('alert')).toHaveTextContent('Coś poszło nie tak.');
    expect(log).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ message: 'boom' }));

    await userEvent.setup().click(screen.getByRole('button', { name: 'Wyczyść dane demo i odśwież' }));
    expect(localStorage.getItem('gearroom-poc')).toBeNull();
    expect(localStorage.getItem('other-key')).toBe('keep');
    expect(reload).toHaveBeenCalledOnce();
  });
});
