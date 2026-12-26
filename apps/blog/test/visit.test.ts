import { expect, test } from 'vitest'
import { deviceOf, isBot, isOwnPage, parseSeen, siteOf } from '../lib/visit'

const view = '0b6f0c1e-1111-4222-a333-444455556666'

test('a good message is kept and trimmed', () => {
  const seen = parseSeen(JSON.stringify({ view, path: '/one', seconds: 12.6, depth: 140, actions: [{ kind: 'click', target: '/two' }, { kind: 'hack', target: 'x' }, null] }))
  expect(seen).toEqual({ view, path: '/one', missing: false, referrer: '', seconds: 13, depth: 100, actions: [{ kind: 'click', target: '/two' }] })
})

test('nonsense is refused', () => {
  for (const body of ['', 'null', '[]', '{}', JSON.stringify({ view: 'x', path: '/' }), JSON.stringify({ view, path: 'one' })]) {
    expect(parseSeen(body)).toBeNull()
  }
})

test('the referrer is only the site, and never the blog itself', () => {
  expect(siteOf('https://www.google.com/search?q=x', 'blog.com')).toBe('google.com')
  expect(siteOf('https://blog.com/one', 'blog.com')).toBeNull()
  expect(siteOf('', 'blog.com')).toBeNull()
})

test('devices and bots are told apart', () => {
  expect(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) Mobile/15E148')).toBe('phone')
  expect(deviceOf('Mozilla/5.0 (Linux; Android 16; Tab) Safari')).toBe('tablet')
  expect(deviceOf('Mozilla/5.0 (X11; Linux x86_64) Chrome/140')).toBe('computer')
  expect(isBot('Mozilla/5.0 (compatible; Googlebot/2.1)')).toBe(true)
  expect(isBot('Mozilla/5.0 (X11; Linux x86_64) Chrome/140')).toBe(false)
})

test('only pages of the blog can report a visit', () => {
  const from = (headers: Record<string, string>) => isOwnPage(new Headers({ host: 'blog.com', ...headers }))
  expect(from({ 'sec-fetch-site': 'same-origin' })).toBe(true)
  expect(from({ origin: 'https://blog.com' })).toBe(true)
  expect(from({ 'sec-fetch-site': 'cross-site', origin: 'https://blog.com' })).toBe(false)
  expect(from({ origin: 'https://evil.com' })).toBe(false)
  expect(from({})).toBe(false)
})
