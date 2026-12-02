import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText } from './copyText';

const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const setClipboard = (value: unknown) =>
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });

afterEach(() => {
  if (original) Object.defineProperty(navigator, 'clipboard', original);
  else delete (navigator as { clipboard?: unknown }).clipboard;
});

describe('copyText', () => {
  it('kopiuje przez navigator.clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    await expect(copyText('abc')).resolves.toBe('copied');
    expect(writeText).toHaveBeenCalledWith('abc');
  });

  it('bez navigator.clipboard zwraca manual', async () => {
    setClipboard(undefined);
    await expect(copyText('abc')).resolves.toBe('manual');
  });

  it('przy odrzuceniu zwraca manual', async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('denied')) });
    await expect(copyText('abc')).resolves.toBe('manual');
  });
});
