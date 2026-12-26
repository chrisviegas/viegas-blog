'use server'

import { redirect } from 'next/navigation'
import { getDb } from '@viegas/core/db'
import { tryCode } from '@viegas/core/login'
import { hasValidCode, isRightCode, safeNextPath } from '../../lib/auth'
import { newPostPath } from '../../lib/new-post'
import { setSessionCookie } from '../../lib/session'

export type EnterState = { error: string | null; attempt: number }

export async function enter(previous: EnterState, formData: FormData): Promise<EnterState> {
  const expected = process.env.MANAGE_CODE
  if (!hasValidCode(expected)) {
    throw new Error('MANAGE_CODE must be set and at least 8 characters long.')
  }
  const given = formData.get('code')
  const next = formData.get('next')
  const matched = typeof given === 'string' && isRightCode(given, expected)
  const outcome = await tryCode(getDb(), matched)
  const attempt = previous.attempt + 1
  if (outcome === 'wait') return { error: 'Too many tries. Wait a minute.', attempt }
  if (outcome === 'wrong') return { error: "That's not the code.", attempt }
  await setSessionCookie()
  const path = safeNextPath(typeof next === 'string' ? next : undefined)
  redirect(path === '/new' ? newPostPath() : path)
}
