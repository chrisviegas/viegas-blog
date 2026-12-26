import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Client } from 'pg'

/** Brings the tables up to date. Safe to run many times, even at the same time. */
const address = process.env.DATABASE_URL
if (!address) throw new Error('DATABASE_URL is not set. Copy .env.example to .env first.')

/** The lock below needs a direct connection. On Neon that is the same address without `-pooler`. */
const client = new Client({ connectionString: address.replace('-pooler.', '.') })
await client.connect()
try {
  await client.query('select pg_advisory_lock(4321)')
  const db = drizzle(client)
  await migrate(db, { migrationsFolder: new URL('../migrations', import.meta.url).pathname })
  console.log('Database is up to date.')
} finally {
  await client.end()
}
