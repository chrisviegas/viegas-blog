import { PGlite } from '@electric-sql/pglite'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { beforeAll, beforeEach } from 'vitest'
import type { Db } from '../src/db.ts'
import * as schema from '../src/schema.ts'

/** A Postgres in memory with the real tables, emptied before each test. It takes seconds to start, so a file shares one. */
export function testDb(): Db {
  const db = drizzle(new PGlite(), { schema })
  beforeAll(() => migrate(db, { migrationsFolder: new URL('../migrations', import.meta.url).pathname }))
  beforeEach(async () => {
    await db.execute(sql`truncate posts, projects, versions, images, views, actions, login_failures`)
  })
  return db
}
