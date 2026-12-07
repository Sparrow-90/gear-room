import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AssetStatus } from '../domain/types';
import { StatusBadge } from './StatusBadge';

const STATUSES: [AssetStatus, string, string][] = [
  ['AVAILABLE', 'Dostępny', '--status-available'],
  ['CHECKED_OUT', 'Pobrany', '--status-checked-out'],
  ['NEEDS_ATTENTION', 'Wymaga uwagi', '--status-attention'],
  ['ARCHIVED', 'Wycofany', '--status-archived'],
];
// jsdom does not apply imported CSS (and Vitest empties CSS imports), so the rules are read from the files (cwd = gearroom).
const css = readFileSync(join(process.cwd(), 'src/ui/shared.css'), 'utf8');
const tokens = readFileSync(join(process.cwd(), 'src/styles/tokens.css'), 'utf8');

describe('StatusBadge — kolorowe statusy (wariant B)', () => {
  it.each(STATUSES)('%s: tekst „%s” i atrybut data-status (kolor nie jest jedynym nośnikiem)', (status, label) => {
    render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toHaveAttribute('data-status', status);
  });

  it.each(STATUSES)('%s ma własne tło z tokenu %s', (status, _label, token) => {
    expect(tokens).toMatch(new RegExp(`${token}:\\s*#[0-9a-f]{6}`, 'i'));
    expect(css).toMatch(new RegExp(`\\.status-badge\\[data-status='${status}'\\]\\s*\\{[^}]*background:\\s*var\\(${token}\\)`));
  });

  it('bez ramki i bez pomarańczu marki', () => {
    const base = css.match(/\.status-badge\s*\{[^}]*\}/)?.[0] ?? '';
    expect(base).not.toMatch(/border/);
    expect(css).not.toMatch(/status-badge[^{]*\{[^}]*--accent/);
  });
});
