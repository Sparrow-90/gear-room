import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AssetStatus } from '../domain/types';
import { StatusBadge } from './StatusBadge';

/** Status, label, the chip's ground and its text colour (mockup 2026-12-09 premium, „chip”). */
const STATUSES: [AssetStatus, string, string, string][] = [
  ['AVAILABLE', 'Dostępny', 'var(--paper)', 'var(--ink)'],
  ['CHECKED_OUT', 'Pobrany', 'var(--ink)', '#fff'],
  ['NEEDS_ATTENTION', 'Wymaga uwagi', 'var(--accent)', 'var(--accent-ink)'],
  ['ARCHIVED', 'Wycofany', 'var(--panel)', 'var(--status-archived-ink)'],
];
// jsdom does not apply imported CSS (and Vitest empties CSS imports), so the rules are read from the files (cwd = gearroom).
const css = readFileSync(join(process.cwd(), 'src/ui/shared.css'), 'utf8');
const tokens = readFileSync(join(process.cwd(), 'src/styles/tokens.css'), 'utf8');
const esc = (s: string) => s.replace(/[()[\]-]/g, '\\$&');
const rule = (status: AssetStatus) =>
  css.match(new RegExp(`\\.status-badge\\[data-status='${status}'\\]\\s*\\{[^}]*\\}`))?.[0] ?? '';

describe('StatusBadge — chip z kropką', () => {
  it.each(STATUSES)('%s: tekst „%s” i atrybut data-status (kolor nie jest jedynym nośnikiem)', (status, label) => {
    render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toHaveAttribute('data-status', status);
  });

  it.each(STATUSES)('%s: tło %s, tekst %s', (status, _label, ground, ink) => {
    expect(rule(status)).toMatch(new RegExp(`background:\\s*${esc(ground)}`));
    if (ink !== 'var(--ink)') expect(rule(status)).toMatch(new RegExp(`(^|[^-])color:\\s*${esc(ink)}`));
  });

  it('kropka przed tekstem (dekoracja: pseudo-element, nie treść)', () => {
    expect(css).toMatch(/\.status-badge::before\s*\{[^}]*content:\s*''[^}]*width:\s*7px[^}]*height:\s*7px/);
    expect(css).toMatch(/\.status-badge\[data-status='AVAILABLE'\]::before\s*\{[^}]*background:\s*var\(--ok\)/);
    expect(css).toMatch(/\.status-badge\[data-status='ARCHIVED'\]::before\s*\{[^}]*background:\s*transparent/);
  });

  it('dostępny ma czarną ramkę, wycofany przerywaną', () => {
    expect(rule('AVAILABLE')).toMatch(/border-color:\s*var\(--ink\)/);
    expect(rule('ARCHIVED')).toMatch(/border:\s*1px dashed var\(--muted\)/);
  });

  it('tokeny: --paper i --status-archived-ink zostają, stare pastelowe tła znikają', () => {
    expect(tokens).toMatch(/--paper:\s*#[0-9a-f]{6}/i);
    expect(tokens).toMatch(/--status-archived-ink:\s*#[0-9a-f]{6}/i);
    expect(tokens).not.toMatch(/--status-(available|checked-out|attention|archived):/);
  });
});
