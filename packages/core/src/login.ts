import { count, eq, gte } from 'drizzle-orm'
import type { Db } from './db.ts'
import { loginFailures } from './schema.ts'

const PER_MINUTE = 10

/**
 * Checks one try of the code. `isRight` is the result of comparing it.
 * Each try is written down before it is judged, so many tries at the same time also count.
 */
export async function tryCode(db: Db, isRight: boolean): Promise<'right' | 'wrong' | 'wait'> {
  const [row] = await db.insert(loginFailures).values({}).returning({ id: loginFailures.id })
  const lastMinute = gte(loginFailures.at, new Date(Date.now() - 60_000))
  const [recent] = await db.select({ total: count() }).from(loginFailures).where(lastMinute)
  if (recent!.total > PER_MINUTE) return 'wait'
  if (!isRight) return 'wrong'
  await db.delete(loginFailures).where(eq(loginFailures.id, row!.id))
  return 'right'
}
