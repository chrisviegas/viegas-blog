import { sql } from 'drizzle-orm'
import { expect, test } from 'vitest'
import { tryCode } from '../src/login.ts'
import { testDb } from './db.ts'

const db = testDb()

test('ten wrong tries in a minute close the door, even for the right code', async () => {
  for (let n = 0; n < 10; n++) expect(await tryCode(db, false)).toBe('wrong')
  expect(await tryCode(db, true)).toBe('wait')
  await db.execute(sql`update login_failures set at = at - interval '2 minutes'`)
  expect(await tryCode(db, true)).toBe('right')
})

test('right tries do not count', async () => {
  for (let n = 0; n < 20; n++) expect(await tryCode(db, true)).toBe('right')
})

test('tries at the same time are all counted', async () => {
  const results = await Promise.all(Array.from({ length: 30 }, () => tryCode(db, false)))
  expect(results.filter((result) => result === 'wrong').length).toBeLessThanOrEqual(10)
})
