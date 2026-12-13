import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '../../auth/useAuthStore'
import { EmailLinkError } from './EmailLinkError'

const dismissLinkError = vi.fn(async () => {})

function setup(linkError: 'email' | 'recovery', session: object | null = null) {
  useAuthStore.setState({ phase: 'linkError', linkError, session: session as never, dismissLinkError })
  return render(<EmailLinkError />)
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('EmailLinkError', () => {
  it('email: nagłówek, oba zdania i przejście do logowania', async () => {
    const user = userEvent.setup()
    setup('email')
    expect(screen.getByRole('heading', { name: 'LINK NIEAKTUALNY' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Ten link wygasł albo został już użyty.')
    expect(screen.getByRole('alert')).toHaveTextContent('Jeśli konto jest już potwierdzone, po prostu się zaloguj.')
    expect(screen.queryByRole('button', { name: 'Wyślij nowy link' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Przejdź do logowania' }))
    expect(dismissLinkError).toHaveBeenCalledTimes(1)
  })

  it('recovery: bez zdania o logowaniu; „Wyślij nowy link” pokazuje RESET HASŁA', async () => {
    const user = userEvent.setup()
    setup('recovery')
    expect(screen.getByRole('alert')).toHaveTextContent('Ten link wygasł albo został już użyty.')
    expect(screen.getByRole('alert')).not.toHaveTextContent('po prostu się zaloguj')
    expect(screen.getByRole('button', { name: 'Przejdź do logowania' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Wyślij nowy link' }))
    expect(screen.getByRole('heading', { name: 'RESET HASŁA' })).toBeInTheDocument()
    expect(dismissLinkError).not.toHaveBeenCalled()
  })

  it('recovery + sesja: „Przejdź do aplikacji” zamiast logowania', async () => {
    const user = userEvent.setup()
    setup('recovery', { user: { id: 'u1' } })
    expect(screen.queryByRole('button', { name: 'Przejdź do logowania' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Przejdź do aplikacji' }))
    expect(dismissLinkError).toHaveBeenCalledTimes(1)
  })

  it('recovery: logowanie z lokalnego ekranu resetu wywołuje dismissLinkError', async () => {
    const user = userEvent.setup()
    const signIn = vi.fn(async () => ({ ok: true as const }))
    setup('recovery')
    useAuthStore.setState({ signIn })
    await user.click(screen.getByRole('button', { name: 'Wyślij nowy link' }))
    await user.click(screen.getByRole('button', { name: 'Masz konto? Zaloguj się' }))
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl')
    await user.type(screen.getByLabelText('Hasło'), 'tajne1234')
    await user.click(screen.getByRole('button', { name: 'Zaloguj się' }))
    expect(signIn).toHaveBeenCalled()
    expect(dismissLinkError).toHaveBeenCalledTimes(1)
  })

  it('alert dostaje fokus po renderze', () => {
    setup('email')
    expect(screen.getByRole('alert')).toHaveFocus()
  })
})
