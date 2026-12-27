import { and, desc, eq, inArray, isNotNull, isNull, lt, max, or, sql } from 'drizzle-orm'
import type { Db } from './db.ts'
import { readingMinutes, renderPost, summaryOf, titleOf } from './markdown.ts'
import { images, posts, projects, versions } from './schema.ts'
import { slugify } from './slug.ts'

const RESERVED = new Set(['rss', 'opengraph-image', 'api', 'new', 'write', 'enter', 'uploads', 'visits'])
const TRASH_DAYS = 30

export type Post = typeof posts.$inferSelect
export type Version = typeof versions.$inferSelect
export type State = 'draft' | 'published' | 'changed'
export type Listed = { slug: string; title: string; summary: string; date: Date; minutes: number }
export type Managed = { id: string; slug: string | null; title: string; summary: string; state: State; date: Date }

/** Raised when a post cannot be published as it is. The message is meant for the writer. */
export class PublishError extends Error {}

const isPublic = and(isNotNull(posts.published), isNull(posts.deletedAt))

/** Whether readers see the post, and whether they see its latest text. */
export function stateOf(post: Pick<Post, 'draft' | 'published'>): State {
  if (post.published === null) return 'draft'
  return post.published === post.draft ? 'published' : 'changed'
}

/** Public posts, newest first. */
export async function listPublished(db: Db): Promise<Listed[]> {
  const rows = await db.select().from(posts).where(isPublic).orderBy(desc(posts.publishedAt), posts.id)
  return rows.map((row) => ({
    slug: row.slug!,
    title: titleOf(row.published!),
    summary: summaryOf(row.published!),
    date: row.publishedAt!,
    minutes: readingMinutes(renderPost(row.published!).html),
  }))
}

/** The address of each public post, newest first, and when readers last got a new text of it. */
export async function listAddresses(db: Db): Promise<{ slug: string; changed: Date }[]> {
  const rows = await db.select({ slug: posts.slug, date: posts.publishedAt, changed: max(versions.createdAt) }).from(posts)
    .leftJoin(versions, and(eq(versions.postId, posts.id), versions.wasPublic))
    .where(isPublic).groupBy(posts.id).orderBy(desc(posts.publishedAt), posts.id)
  return rows.map((row) => ({ slug: row.slug!, changed: row.changed ?? row.date! }))
}

/** The public text of one post. */
export async function getPublished(db: Db, slug: string): Promise<{ text: string; date: Date } | null> {
  const [row] = await db.select().from(posts).where(and(isPublic, eq(posts.slug, slug)))
  return row ? { text: row.published!, date: row.publishedAt! } : null
}

/** Every post outside the trash, for the management app. */
export async function listAll(db: Db): Promise<Managed[]> {
  const rows = await db.select().from(posts).where(isNull(posts.deletedAt))
  return rows
    .map((row) => ({
      id: row.id,
      slug: row.slug,
      title: titleOf(row.draft),
      summary: summaryOf(row.draft),
      state: stateOf(row),
      date: row.published === null ? row.updatedAt : row.publishedAt!,
    }))
    .sort((a, b) => b.date.getTime() - a.date.getTime())
}

/** One post by id, as long as it is not in the trash. */
export async function getPost(db: Db, id: string): Promise<Post | null> {
  const [row] = await db.select().from(posts).where(and(eq(posts.id, id), isNull(posts.deletedAt)))
  return row ?? null
}

export type Saved = { revision: number; conflict: boolean }

/** Keeps a text that is about to be replaced, unless it is already among the versions. */
async function keepDraft(db: Db, post: Post): Promise<void> {
  if (!post.draft.trim()) return
  const same = and(eq(versions.postId, post.id), eq(versions.text, post.draft))
  const [kept] = await db.select({ id: versions.id }).from(versions).where(same).limit(1)
  if (!kept) await db.insert(versions).values({ postId: post.id, text: post.draft, wasPublic: false })
}

/**
 * Saves what is being written. Creates the post on the first save. Null when the post is in the trash.
 * `base` is the revision the writer started from. If someone saved another text since then, that text goes to `versions`.
 */
export async function saveDraft(db: Db, id: string, text: string, base?: number): Promise<Saved | null> {
  return db.transaction(async (tx) => {
    await tx.insert(posts).values({ id }).onConflictDoNothing()
    const [post] = await tx.select().from(posts).where(eq(posts.id, id)).for('update')
    if (post!.deletedAt) return null
    if (post!.draft === text) return { revision: post!.revision, conflict: false }
    const conflict = base !== undefined && base !== post!.revision
    if (conflict) await keepDraft(tx, post!)
    const revision = post!.revision + 1
    await tx.update(posts).set({ draft: text, revision, updatedAt: new Date() }).where(eq(posts.id, id))
    return { revision, conflict }
  })
}

async function freeSlug(db: Db, title: string): Promise<string> {
  const base = slugify(title) || 'post'
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`
    if (RESERVED.has(slug)) continue
    const [taken] = await db.select({ id: posts.id }).from(posts).where(eq(posts.slug, slug))
    if (!taken) return slug
  }
}

/** Makes this text the one readers see and keeps a copy of it in `versions`. */
export async function publish(
  db: Db,
  id: string,
  text: string,
  base?: number,
): Promise<Saved & { slug: string; date: Date }> {
  const title = titleOf(text)
  if (!title) throw new PublishError('Add a title first. Start the first line with "# ".')
  return db.transaction(async (tx) => {
    const saved = await saveDraft(tx, id, text, base)
    if (!saved) throw new PublishError('This post is in the trash.')
    const [post] = await tx.select().from(posts).where(eq(posts.id, id)).for('update')
    const slug = post!.slug ?? (await freeSlug(tx, title))
    const date = post!.publishedAt ?? new Date()
    await tx.update(posts).set({ published: text, publishedAt: date, slug }).where(eq(posts.id, id))
    await tx.insert(versions).values({ postId: id, text, wasPublic: true })
    return { ...saved, slug, date }
  })
}

/** Takes a post off the blog. The draft, address and date stay. */
export async function unpublish(db: Db, id: string): Promise<void> {
  await db.update(posts).set({ published: null, updatedAt: new Date() }).where(eq(posts.id, id))
}

/** Puts an old version in the draft and keeps the text it replaces. Readers see it only after the next publish. */
export async function restoreVersion(db: Db, id: string, versionId: number): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [post] = await tx.select().from(posts).where(and(eq(posts.id, id), isNull(posts.deletedAt))).for('update')
    const version = await getVersion(tx, id, versionId)
    if (!post || !version) return false
    if (version.text === post.draft) return true
    await keepDraft(tx, post)
    const next = { draft: version.text, revision: post.revision + 1, updatedAt: new Date() }
    await tx.update(posts).set(next).where(eq(posts.id, id))
    return true
  })
}

/** Old texts of a post, newest first. */
export async function listVersions(db: Db, id: string): Promise<Version[]> {
  return db.select().from(versions).where(eq(versions.postId, id)).orderBy(desc(versions.id))
}

/** One old text of a post. */
export async function getVersion(db: Db, id: string, versionId: number): Promise<Version | null> {
  const [row] = await db.select().from(versions).where(and(eq(versions.postId, id), eq(versions.id, versionId)))
  return row ?? null
}

/** Moves a post to the trash, which also takes it off the blog. */
export async function remove(db: Db, id: string): Promise<void> {
  await db.update(posts).set({ deletedAt: new Date() }).where(eq(posts.id, id))
}

/** Takes a post out of the trash. */
export async function restore(db: Db, id: string): Promise<void> {
  await db.update(posts).set({ deletedAt: null }).where(eq(posts.id, id))
}

/**
 * Deletes posts and projects that spent 30 days in the trash. Returns the image files nothing uses anymore, including
 * project images that were replaced or never saved.
 */
export async function emptyTrash(db: Db, now = new Date()): Promise<string[]> {
  const limit = new Date(now.getTime() - TRASH_DAYS * 86_400_000)
  return db.transaction(async (tx) => {
    const old = lt(posts.deletedAt, limit)
    const loose = and(isNull(images.postId), lt(images.createdAt, limit))
    const files = await tx.select({ id: images.id, url: images.url }).from(images)
      .leftJoin(posts, eq(images.postId, posts.id)).where(or(old, loose))
    await tx.delete(posts).where(old)
    await tx.delete(projects).where(lt(projects.deletedAt, limit))
    const unused: typeof files = []
    for (const file of files) {
      const uses = or(sql`strpos(${posts.draft}, ${file.url}) > 0`, sql`strpos(${posts.published}, ${file.url}) > 0`)
      const [post] = await tx.select({ id: posts.id }).from(posts).where(uses).limit(1)
      const [project] = await tx.select({ id: projects.id }).from(projects).where(eq(projects.image, file.url)).limit(1)
      if (!post && !project) unused.push(file)
    }
    if (unused.length) await tx.delete(images).where(inArray(images.id, unused.map((file) => file.id)))
    return unused.map((file) => file.url)
  })
}

/** Notes an uploaded image and the post it belongs to. A project image belongs to none. */
export async function addImage(
  db: Db,
  image: { postId: string | null; url: string; width: number; height: number; bytes: number },
): Promise<void> {
  if (image.postId) await db.insert(posts).values({ id: image.postId }).onConflictDoNothing()
  await db.insert(images).values(image)
}
