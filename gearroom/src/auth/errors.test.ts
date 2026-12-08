import { describe, expect, it } from 'vitest'
import { authErrorMessage, rpcErrorMessage } from './errors'

describe('authErrorMessage', () => {
  it.each([
    ['invalid_credentials', 'Nieprawidłowy e-mail lub hasło.'],
    ['email_not_confirmed', 'Potwierdź adres e-mail — link wysłaliśmy na Twoją skrzynkę.'],
    ['user_already_exists', 'Konto z tym adresem już istnieje. Zaloguj się.'],
    ['weak_password', 'Hasło musi mieć co najmniej 8 znaków.'],
    ['over_email_send_rate_limit', 'Za dużo prób. Spróbuj za chwilę.'],
    ['over_request_rate_limit', 'Za dużo prób. Spróbuj za chwilę.'],
    ['captcha_failed', 'Weryfikacja przed robotami nie powiodła się. Odśwież stronę i spróbuj ponownie.'],
  ])('maps %s', (code, text) => {
    expect(authErrorMessage({ code, message: 'x' })).toBe(text)
  })

  it('maps network errors', () => {
    const text = 'Brak połączenia z serwerem. Spróbuj ponownie.'
    expect(authErrorMessage({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' })).toBe(text)
    expect(authErrorMessage(new TypeError('Failed to fetch'))).toBe(text)
  })

  it('falls back for unknown errors', () => {
    const text = 'Coś poszło nie tak. Spróbuj ponownie.'
    expect(authErrorMessage({ code: 'nope', message: 'x' })).toBe(text)
    expect(authErrorMessage(null)).toBe(text)
  })
})

describe('rpcErrorMessage', () => {
  it.each([
    ['ALREADY_MEMBER', 'Należysz już do organizacji.'],
    ['INVITE_INVALID', 'Zaproszenie lub kod jest nieważny albo wygasł.'],
    ['EMPTY_NAME', 'Podaj nazwę organizacji.'],
    ['INVALID_INPUT', 'Nazwa może mieć najwyżej 80 znaków.'],
    ['HAS_LOANS', 'Najpierw zwróć pobrany sprzęt.'],
    ['CONFIRM_MISMATCH', 'Wpisany tekst się nie zgadza.'],
    ['CONFLICT', 'Zmienił się skład zespołu. Odśwież stronę i spróbuj ponownie.'],
    ['NOT_AUTHENTICATED', 'Sesja wygasła. Zaloguj się ponownie.'],
    ['WHATEVER', 'Coś poszło nie tak. Spróbuj ponownie.'],
  ])('maps %s', (code, text) => {
    expect(rpcErrorMessage(code)).toBe(text)
  })
})
