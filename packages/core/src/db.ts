import { drizzle } from 'drizzle-orm/node-postgres'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import { Pool } from 'pg'
import * as schema from './schema.ts'

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>

const store = globalThis as typeof globalThis & { viegasDb?: Db }

/** The connection to Postgres, opened on first use and shared after that. */
export function getDb(): Db {
  if (!store.viegasDb) {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) throw new Error('DATABASE_URL is not set')
    const pool = new Pool({ connectionString, max: 3, idleTimeoutMillis: 5_000 })
    pool.on('error', (error) => console.error('Idle Postgres connection dropped', error.message))
    store.viegasDb = drizzle(pool, { schema })
  }
  return store.viegasDb
}
