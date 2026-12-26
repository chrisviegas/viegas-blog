import { createHash, createHmac, scryptSync, timingSafeEqual } from 'node:crypto'

export const SESSION_SECONDS = 30 * 86_400
const SESSION_MS = SESSION_SECONDS * 1000
const MIN_CODE_LENGTH = 8
const SALT = 'viegas-manage-session-v1'

const keys = new Map<string, Buffer>()

const digest = (text: string) => createHash('sha256').update(text).digest()

/** Checks whether the configured access code is usable. */
export function hasValidCode(code: string | undefined): code is string {
  return typeof code === 'string' && code.length >= MIN_CODE_LENGTH
}

function deriveKey(code: string): Buffer {
  const cached = keys.get(code)
  if (cached) return cached
  const derived = scryptSync(code, SALT, 32)
  keys.set(code, derived)
  return derived
}

function sign(expires: string, code: string): string {
  return createHmac('sha256', deriveKey(code)).update(expires).digest('hex')
}

/** Compares a submitted code against the configured code in constant time. */
export function isRightCode(given: string, code: string | undefined): boolean {
  if (!hasValidCode(code)) return false
  return timingSafeEqual(digest(given), digest(code))
}

/** Creates a signed session token valid for 30 days. */
export function createSession(code: string | undefined, now = Date.now()): string {
  if (!hasValidCode(code)) throw new Error('MANAGE_CODE must be set and at least 8 characters long.')
  const expires = String(now + SESSION_MS)
  return `${expires}.${sign(expires, code)}`
}

/** Verifies a session token's signature and expiry against the current code. */
export function isValidSession(value: string | undefined, code: string | undefined, now = Date.now()): boolean {
  if (!value || !hasValidCode(code)) return false
  const parts = value.split('.')
  if (parts.length !== 2) return false
  const [expiresText, given] = parts
  if (!expiresText || !given || !/^\d+$/.test(expiresText)) return false
  const expires = Number(expiresText)
  if (!Number.isSafeInteger(expires) || expires <= now) return false
  const expected = sign(expiresText, code)
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** The path to open after the code, as long as it stays in this app. Read the way a browser reads it. */
export function safeNextPath(next: string | undefined): string {
  const here = 'http://app.invalid'
  if (!next?.startsWith('/') || !URL.canParse(next, here)) return '/'
  const url = new URL(next, here)
  return url.origin === here ? url.pathname + url.search : '/'
}
