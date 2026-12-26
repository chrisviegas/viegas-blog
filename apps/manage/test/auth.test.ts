import { expect, test } from 'vitest'
import { createSession, isRightCode, isValidSession, safeNextPath, SESSION_SECONDS } from '../lib/auth'

const CODE = 'correct-horse-battery'
const OTHER = 'another-valid-secret'
const NOW = 1_700_000_000_000

test('good session is valid until expiry', () => {
  const token = createSession(CODE, NOW)
  expect(isValidSession(token, CODE, NOW)).toBe(true)
  expect(isValidSession(token, CODE, NOW + SESSION_SECONDS * 1000 - 1)).toBe(true)
})

test('expired session is rejected', () => {
  const token = createSession(CODE, NOW)
  expect(isValidSession(token, CODE, NOW + SESSION_SECONDS * 1000)).toBe(false)
  expect(isValidSession(token, CODE, NOW + SESSION_SECONDS * 1000 + 60_000)).toBe(false)
})

test('tampered session is rejected', () => {
  const token = createSession(CODE, NOW)
  const [expires, signature] = token.split('.')
  const flipped = (signature![0] === 'a' ? 'b' : 'a') + signature!.slice(1)
  expect(isValidSession(`${expires}.${flipped}`, CODE, NOW)).toBe(false)
  expect(isValidSession(`${Number(expires) + 1}.${signature}`, CODE, NOW)).toBe(false)
})

test('session signed with another code is rejected', () => {
  const token = createSession(CODE, NOW)
  expect(isValidSession(token, OTHER, NOW)).toBe(false)
})

test('garbage session values are rejected', () => {
  for (const value of [
    undefined,
    '',
    'garbage',
    '123.456.789',
    'notanumber.abcdef',
    `${NOW + 60_000}.`,
    '.abcdef',
    `${NOW + 60_000}abc.abcdef`,
    `${NOW + 60_000}.${'é'.repeat(32)}`,
  ]) {
    expect(isValidSession(value, CODE, NOW)).toBe(false)
  }
})

test('missing or short code denies everything', () => {
  const token = createSession(CODE, NOW)
  for (const bad of [undefined, '', '1234567']) {
    expect(() => createSession(bad, NOW)).toThrow()
    expect(isValidSession(token, bad, NOW)).toBe(false)
    expect(isRightCode(bad ?? '', bad)).toBe(false)
  }
})

test('code comparison checks exact match', () => {
  expect(isRightCode(CODE, CODE)).toBe(true)
  expect(isRightCode(OTHER, CODE)).toBe(false)
  expect(isRightCode(`${CODE}x`, CODE)).toBe(false)
  expect(isRightCode('', CODE)).toBe(false)
})

test('the path after the code never leaves the app', () => {
  expect(safeNextPath('/write/1?a=b')).toBe('/write/1?a=b')
  for (const bad of [undefined, '', 'x', 'https://evil.com', '//evil.com', '/\\evil.com', '/\t/evil.com', '/\n/evil.com']) {
    expect(safeNextPath(bad)).toBe('/')
  }
})
