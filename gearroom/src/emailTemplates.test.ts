/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Project root (gearroom/), resolved from this file so the test does not depend on cwd.
// (import.meta.url is an http URL under jsdom; import.meta.dirname is the real directory.)
const ROOT = join(import.meta.dirname, '..');

function read(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8');
}

/**
 * supabase/config.jsonc as an object. Only full-line `//` comments are removed (values such as
 * `http://localhost` contain `//`), then trailing commas before `}` / `]`.
 */
function config() {
  const json = read('supabase/config.jsonc')
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line))
    .join('\n')
    .replace(/,(\s*[}\]])/g, '$1');
  return JSON.parse(json);
}

describe('auth e-mail templates', () => {
  it.each([
    [
      'confirmation',
      '{{ .SiteURL }}/potwierdz?token_hash={{ .TokenHash }}&type=email&next={{ .RedirectTo }}',
      'Potwierdź adres e-mail w Gear Room',
      ['POTWIERDŹ ADRES', 'REJESTRACJA · KROK 1 Z 2', 'Jeśli to nie Ty zakładasz konto'],
    ],
    [
      'recovery',
      '{{ .SiteURL }}/nowe-haslo?token_hash={{ .TokenHash }}&type=recovery',
      'Ustaw nowe hasło do Gear Room',
      ['USTAW NOWE HASŁO', 'KONTO · RESET HASŁA', 'To nie Ty?'],
    ],
  ])('%s template', (name, link, subject, copy) => {
    const html = read(`supabase/templates/${name}.html`);
    expect(html.split(`href="${link}"`).length - 1).toBeGreaterThanOrEqual(1); // button
    expect(html.split(link).length - 1).toBeGreaterThanOrEqual(2); // button + visible fallback
    expect(html).not.toMatch(/\.Data|ConfirmationURL/);
    expect(html).toContain('{{ .Email }}');
    expect(html).toContain('Cześć!');
    expect(html).toContain('name="color-scheme" content="light"');
    expect(html).toContain('{{ .SiteURL }}/regulamin');
    expect(html).toContain('{{ .SiteURL }}/polityka-prywatnosci');
    expect(html).not.toMatch(/<img|<link|@import|<script/i);
    for (const c of copy) expect(html).toContain(c);
    expect(config().auth.email.template[name]).toEqual({ subject, content_path: `./supabase/templates/${name}.html` });
  });
});
