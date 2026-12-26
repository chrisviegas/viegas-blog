import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createSession, isValidSession, SESSION_SECONDS } from './auth'

const COOKIE = 'session'

const readSession = cache(async (): Promise<boolean> => {
  const store = await cookies()
  return isValidSession(store.get(COOKIE)?.value, process.env.MANAGE_CODE)
})

/** Checks whether the current request has a valid session cookie. */
export async function hasSession(): Promise<boolean> {
  return readSession()
}

/** Redirects to /enter when there is no valid session. */
export async function requireSession(): Promise<void> {
  if (!(await hasSession())) redirect('/enter')
}

/** Sets a new signed session cookie for the configured code. */
export async function setSessionCookie(): Promise<void> {
  const token = createSession(process.env.MANAGE_CODE)
  const store = await cookies()
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_SECONDS,
    secure: process.env.NODE_ENV === 'production',
  })
}
