import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { captureEmailLink, parseEmailLink, takeEmailLink } from './emailLink'
import { readJoinToken, saveJoinToken } from './joinToken'

const u = (s: string) => new URL('https://gear-room-bice.vercel.app' + s)

beforeEach(() => {
  localStorage.clear()
  takeEmailLink()
})

afterEach(() => {
  localStorage.clear()
  history.replaceState(null, '', '/')
})

describe('emailLink', () => {
  it('confirmation link with encoded next carries join', () => {
    expect(parseEmailLink(u('/potwierdz?token_hash=abc&type=email&next=https%3A%2F%2Fgear-room-bice.vercel.app%2F%3Fjoin%3DTOK'))).toEqual({ link: { kind: 'email', tokenHash: 'abc' }, join: 'TOK' })
  })
  it('confirmation link copied as plain text (next not encoded) gives the same join', () => {
    expect(parseEmailLink(u('/potwierdz?token_hash=abc&type=email&next=https://gear-room-bice.vercel.app/?join=TOK')).join).toBe('TOK')
  })
  it('recovery link', () => {
    expect(parseEmailLink(u('/nowe-haslo?token_hash=r1&type=recovery'))).toEqual({ link: { kind: 'recovery', tokenHash: 'r1' }, join: null })
  })
  it.each(['/potwierdz/', '//potwierdz'])('path variant %s is recognised', (p) => {
    expect(parseEmailLink(u(`${p}?token_hash=abc&type=email`)).link).toEqual({ kind: 'email', tokenHash: 'abc' })
  })
  it('missing token_hash -> damaged link', () => {
    expect(parseEmailLink(u('/potwierdz?type=email')).link).toEqual({ kind: 'email', tokenHash: null })
  })
  it('type not matching the path -> damaged link', () => {
    expect(parseEmailLink(u('/nowe-haslo?token_hash=x&type=email')).link).toEqual({ kind: 'recovery', tokenHash: null })
  })
  it('next without join, or not a URL -> join null', () => {
    expect(parseEmailLink(u('/potwierdz?token_hash=a&type=email&next=https://gear-room-bice.vercel.app')).join).toBeNull()
    expect(parseEmailLink(u('/potwierdz?token_hash=a&type=email&next=%%%')).join).toBeNull()
  })
  it('other paths are not email links', () => {
    expect(parseEmailLink(u('/regulamin')).link).toBeNull()
    expect(parseEmailLink(u('/?token_hash=a&type=email')).link).toBeNull()
  })
  it('capture strips the URL, keeps the link for one take, stores join', () => {
    history.replaceState(null, '', '/potwierdz?token_hash=a&type=email&next=https%3A%2F%2Fx.pl%2F%3Fjoin%3DJ')
    captureEmailLink(new URL(location.href))
    expect(location.pathname + location.search).toBe('/')
    expect(readJoinToken()).toBe('J')
    expect(takeEmailLink()).toEqual({ kind: 'email', tokenHash: 'a' })
    expect(takeEmailLink()).toBeNull()
  })
  it('capture without join keeps an earlier stored join token', () => {
    saveJoinToken('EARLIER')
    captureEmailLink(u('/nowe-haslo?token_hash=r&type=recovery'))
    expect(readJoinToken()).toBe('EARLIER')
  })
  it('capture on another path changes nothing', () => {
    history.replaceState(null, '', '/regulamin')
    captureEmailLink(new URL(location.href))
    expect(location.pathname).toBe('/regulamin')
    expect(takeEmailLink()).toBeNull()
  })
})
