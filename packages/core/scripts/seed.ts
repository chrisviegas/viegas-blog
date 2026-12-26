import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { getDb } from '../src/db.ts'
import { listAll, publish } from '../src/posts.ts'
import { saveProject } from '../src/projects.ts'
import { posts } from '../src/schema.ts'

/** Fills an empty local database with made-up posts and projects, so there is something to look at. */
const { hostname } = new URL(process.env.DATABASE_URL ?? 'postgres://none')
if (!['localhost', '127.0.0.1'].includes(hostname)) throw new Error('The sample posts are only for a local database.')

const db = getDb()
if ((await listAll(db)).length) {
  console.log('There are posts already. Nothing changed.')
  process.exit()
}

const sqlite = `# One SQLite file and a nightly backup

If I lose the server, *I lose one day of expenses at most.* Here's how that works.

Pila is my finance app. Everything I spend goes into one SQLite file, on one server.

Every night a job copies that file. If I lose the server, I start the same Docker image on another one and restore the copy. In the worst case, I lose a day.

## How the copy is made

Copying the file while the app is running can go wrong, because it may be in the middle of a write. SQLite has its own command for this.

\`\`\`sh
sqlite3 pila.db ".backup copy.db"
\`\`\`

A script runs it every night.

## What about Postgres?

Pila also runs on Postgres. I don't use it, because I'm the only person writing to it and SQLite is enough.
`
const short = (title: string, line: string) => `# ${title}\n\n${line}\n`
const samples: [string, string][] = [
  ['2026-12-24', sqlite],
  ['2026-12-23', short('Why my Neovim has no plugin manager', '65 plugins became one.')],
  ['2026-12-18', short('Asking an AI how much I spent', 'I type the question and it reads my expenses.')],
  ['2026-12-10', short('I made my own finance app', 'Every expense in one place.')],
  ['2026-11-28', short("A Linux I don't have to configure", 'Omarchy, out of the box.')],
  ['2026-11-20', '# Hello, world\n'],
  ['2026-11-14', short('Keeping my dotfiles in one repo', 'One folder, one command.')],
  ['2026-11-07', short('Why I write my own tools', 'They do one thing, the way I like it.')],
  ['2026-10-30', short('A small home server', 'It runs everything I made so far.')],
]
for (const [day, text] of samples) {
  const id = randomUUID()
  await publish(db, id, text)
  await db.update(posts).set({ publishedAt: new Date(`${day}T12:00:00-03:00`) }).where(eq(posts.id, id))
}
await db.insert(posts).values({ id: randomUUID(), draft: short('Moving this blog to Postgres', 'Two apps, one database.') })
for (const [name, about] of [
  ['Pila', 'My finance app. It tells me how much I spent.'],
  ['weld', 'My Neovim setup, in one plugin.'],
  ['This blog', 'Still being built.'],
] as const) {
  await saveProject(db, { id: randomUUID(), name, about, link: null, repo: null, image: null })
}
console.log(`Added ${samples.length} sample posts, one draft and three projects.`)
process.exit()
