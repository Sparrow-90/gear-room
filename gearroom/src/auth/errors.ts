const GENERIC = 'Coś poszło nie tak. Spróbuj ponownie.'
export const NETWORK_MESSAGE = 'Brak połączenia z serwerem. Spróbuj ponownie.'
const RATE_LIMIT = 'Za dużo prób. Spróbuj za chwilę.'

const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: 'Nieprawidłowy e-mail lub hasło.',
  email_not_confirmed: 'Potwierdź adres e-mail — link wysłaliśmy na Twoją skrzynkę.',
  user_already_exists: 'Konto z tym adresem już istnieje. Zaloguj się.',
  weak_password: 'Hasło musi mieć co najmniej 8 znaków.',
  over_email_send_rate_limit: RATE_LIMIT,
  over_request_rate_limit: RATE_LIMIT,
  captcha_failed: 'Weryfikacja przed robotami nie powiodła się. Odśwież stronę i spróbuj ponownie.',
}

const RPC_MESSAGES: Record<string, string> = {
  ALREADY_MEMBER: 'Należysz już do organizacji.',
  INVITE_INVALID: 'Zaproszenie lub kod jest nieważny albo wygasł.',
  EMPTY_NAME: 'Podaj nazwę organizacji.',
  INVALID_INPUT: 'Nazwa może mieć najwyżej 80 znaków.',
  HAS_LOANS: 'Najpierw zwróć pobrany sprzęt.',
  CONFIRM_MISMATCH: 'Wpisany tekst się nie zgadza.',
  CONFLICT: 'Zmienił się skład zespołu. Odśwież stronę i spróbuj ponownie.',
  NOT_AUTHENTICATED: 'Sesja wygasła. Zaloguj się ponownie.',
}

function isNetworkError(err: { name?: unknown; message?: unknown }): boolean {
  const name = typeof err.name === 'string' ? err.name : ''
  const message = typeof err.message === 'string' ? err.message : ''
  return (
    name === 'AuthRetryableFetchError' ||
    /failed to fetch|networkerror|network request failed|load failed/i.test(message)
  )
}

export function authErrorMessage(err: unknown): string {
  if (typeof err !== 'object' || err === null) return GENERIC
  const e = err as { code?: unknown; name?: unknown; message?: unknown }
  if (typeof e.code === 'string' && Object.hasOwn(AUTH_MESSAGES, e.code)) return AUTH_MESSAGES[e.code]
  if (isNetworkError(e)) return NETWORK_MESSAGE
  return GENERIC
}

export function rpcErrorMessage(code: string): string {
  return (Object.hasOwn(RPC_MESSAGES, code) ? RPC_MESSAGES[code] : GENERIC)
}
