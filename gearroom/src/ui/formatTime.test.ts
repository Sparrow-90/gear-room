import { describe, expect, it } from 'vitest';
import { formatTime } from './formatTime';

describe('formatTime', () => {
  it('formats in local time, not UTC', () => {
    const iso = '2026-01-01T23:45:00.000Z';
    const d = new Date(iso);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    expect(formatTime(iso)).toContain(`${hh}:${mm}`);
  });
});
