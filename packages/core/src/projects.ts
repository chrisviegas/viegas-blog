import { and, asc, eq, isNull, max } from 'drizzle-orm'
import type { Db } from './db.ts'
import { MAX_ABOUT, MAX_NAME } from './limits.ts'
import { images, projects } from './schema.ts'

export type Project = Pick<typeof projects.$inferSelect, 'id' | 'name' | 'about' | 'link' | 'repo' | 'image'>

/** Raised when a project cannot be saved as it is. The message is meant for the writer. */
export class ProjectError extends Error {}

const columns = {
  id: projects.id,
  name: projects.name,
  about: projects.about,
  link: projects.link,
  repo: projects.repo,
  image: projects.image,
}

/** The projects on the home page, in the order they show. */
export async function listProjects(db: Db): Promise<Project[]> {
  return db.select(columns).from(projects).where(isNull(projects.deletedAt)).orderBy(asc(projects.position), projects.id)
}

/** One project, also when it is in the trash. */
export async function getProject(db: Db, id: string): Promise<(Project & { deleted: boolean }) | null> {
  const [row] = await db.select().from(projects).where(eq(projects.id, id))
  if (!row) return null
  const { name, about, link, repo, image } = row
  return { id, name, about, link, repo, image, deleted: row.deletedAt !== null }
}

/** `github.com/me` becomes `https://github.com/me`. An empty text means no link. */
export function readLink(text: string, what = 'link'): string | null {
  const typed = text.trim()
  if (!typed) return null
  const link = /^[a-z][a-z\d+.-]*:/i.test(typed) ? typed : `https://${typed}`
  const url = URL.canParse(link) ? new URL(link) : null
  if (!url || !/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) {
    throw new ProjectError(`That ${what} doesn't work. It should look like https://example.com.`)
  }
  return link
}

/** Adds a project after the others, or changes the one with this id. Saving a project from the trash brings it back. */
export async function saveProject(db: Db, given: Project): Promise<void> {
  const name = given.name.trim()
  const about = given.about.trim().replace(/\s+/g, ' ')
  if (!name) throw new ProjectError('Add a name first.')
  if (name.length > MAX_NAME || about.length > MAX_ABOUT) throw new ProjectError('This text is too long.')
  const link = readLink(given.link ?? '', 'website link')
  const repo = readLink(given.repo ?? '', 'repo link')
  await db.transaction(async (tx) => {
    if (given.image) {
      const [known] = await tx.select({ id: images.id }).from(images).where(eq(images.url, given.image)).limit(1)
      if (!known) throw new ProjectError('The image is gone. Add it again.')
    }
    const [last] = await tx.select({ position: max(projects.position) }).from(projects)
    const fields = { name, about, link, repo, image: given.image, deletedAt: null }
    await tx.insert(projects).values({ id: given.id, position: (last?.position ?? 0) + 1, ...fields })
      .onConflictDoUpdate({ target: projects.id, set: fields })
  })
}

/** Swaps a project with the one before it. */
export async function moveProjectUp(db: Db, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    const ids = (await listProjects(tx)).map((project) => project.id)
    const at = ids.indexOf(id)
    if (at < 1) return
    ids.splice(at - 1, 0, ...ids.splice(at, 1))
    for (const [index, each] of ids.entries()) {
      await tx.update(projects).set({ position: index + 1 }).where(eq(projects.id, each))
    }
  })
}

/** Moves a project to the trash, which also takes it off the blog. */
export async function removeProject(db: Db, id: string): Promise<void> {
  await db.update(projects).set({ deletedAt: new Date() }).where(and(eq(projects.id, id), isNull(projects.deletedAt)))
}

/** Takes a project out of the trash. */
export async function restoreProject(db: Db, id: string): Promise<void> {
  await db.update(projects).set({ deletedAt: null }).where(eq(projects.id, id))
}
