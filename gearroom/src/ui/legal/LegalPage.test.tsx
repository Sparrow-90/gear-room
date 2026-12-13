import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LegalPage } from './LegalPage'
import { LEGAL_PATHS, legalPageFromPath } from './legalRoute'

describe('legalPageFromPath', () => {
  it.each([
    ['/regulamin', 'terms'],
    ['/regulamin/', 'terms'],
    ['/polityka-prywatnosci', 'privacy'],
    ['/polityka-prywatnosci/', 'privacy'],
    ['/', null],
    ['/regulaminx', null],
    ['/team', null],
  ])('%s → %s', (path, page) => {
    expect(legalPageFromPath(path)).toBe(page)
  })

  it('vercel.json rewrites both paths, with and without a trailing slash', async () => {
    const { readFileSync } = await import('node:fs')
    const cfg = JSON.parse(readFileSync(`${process.cwd()}/vercel.json`, 'utf8')) as { rewrites: { source: string; destination: string }[] }
    const sources = cfg.rewrites.filter((r) => r.destination === '/index.html').map((r) => r.source)
    for (const p of ['/regulamin', '/regulamin/', '/polityka-prywatnosci', '/polityka-prywatnosci/']) expect(sources).toContain(p)
  })

  it('the Regulamin version matches its effective date', async () => {
    const { LEGAL_VERSION, LEGAL_EFFECTIVE } = await import('./legalRoute')
    expect(LEGAL_VERSION).toBe('2026-12-09')
    expect(LEGAL_EFFECTIVE).toBe('Obowiązuje od 9 grudnia 2026 r.')
  })

  it('paths are the public URLs', () => {
    expect(LEGAL_PATHS).toEqual({ terms: '/regulamin', privacy: '/polityka-prywatnosci' })
  })
})

describe('LegalPage', () => {
  it('Regulamin: title, provider, contact, back link', () => {
    render(<LegalPage page="terms" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Regulamin Gear Room' })).toBeInTheDocument()
    expect(screen.getByText(/Obowiązuje od 9 grudnia 2026/)).toBeInTheDocument()
    expect(screen.getAllByText(/Mateusz Wróbel/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/gearroom\.powiadomienia@gmail\.com/).length).toBeGreaterThan(0)
    expect(screen.getByText(/ukończyły 16 lat/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Wróć do Gear Room/ })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'Polityka prywatności' })).toHaveAttribute('href', '/polityka-prywatnosci')
    expect(document.title).toBe('Regulamin · Gear Room')
    expect(screen.getByText('BETA')).toBeInTheDocument()
    expect(screen.getByText('© 2026 Mateusz Wróbel')).toBeInTheDocument()
  })

  it('Polityka prywatności: administrator, table, rights, UODO', () => {
    render(<LegalPage page="privacy" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Polityka prywatności Gear Room' })).toBeInTheDocument()
    expect(screen.getByText(/Administratorem Twoich danych osobowych jest/)).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByText(/Usunięty użytkownik/)).toBeInTheDocument()
    expect(screen.getByText(/Prezesa Urzędu Ochrony Danych Osobowych/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Regulamin' })).toHaveAttribute('href', '/regulamin')
    expect(document.title).toBe('Polityka prywatności · Gear Room')
  })
})
