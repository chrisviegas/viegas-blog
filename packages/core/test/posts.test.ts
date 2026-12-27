import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { beforeEach, expect, test } from 'vitest'
import * as core from '../src/posts.ts'
import { images, posts, versions } from '../src/schema.ts'
import { testDb } from './db.ts'

const db = testDb()
let id: string
beforeEach(() => {
  id = randomUUID()
})

test('a draft is saved, but readers do not see it', async () => {
  await core.saveDraft(db, id, '# One')
  await core.saveDraft(db, id, '# One\n\nMore')
  expect((await core.getPost(db, id))!.draft).toBe('# One\n\nMore')
  expect(await core.listPublished(db)).toEqual([])
  expect((await core.listAll(db))[0]).toMatchObject({ id, title: 'One', summary: 'More', state: 'draft' })
})

test('readers keep the old text until the post is updated', async () => {
  const first = await core.publish(db, id, '# One\n\nOld')
  await core.saveDraft(db, id, '# Renamed\n\nNew')
  expect((await core.getPublished(db, 'one'))!.text).toBe('# One\n\nOld')
  expect((await core.listAll(db))[0]!.state).toBe('changed')
  const second = await core.publish(db, id, '# Renamed\n\nNew')
  expect([second.slug, second.date]).toEqual([first.slug, first.date])
  expect((await core.listPublished(db))[0]).toMatchObject({ slug: 'one', title: 'Renamed' })
})

test('addresses are unique and never take a page of the blog', async () => {
  expect((await core.publish(db, id, '# Olá, "Mundo"! It\'s me')).slug).toBe('ola-mundo-its-me')
  expect((await core.publish(db, randomUUID(), '# Olá mundo its me')).slug).toBe('ola-mundo-its-me-2')
  expect((await core.publish(db, randomUUID(), '# API')).slug).toBe('api-2')
  expect((await core.publish(db, randomUUID(), '# 日本')).slug).toBe('post')
})

test('a post without a title cannot be published', async () => {
  await expect(core.publish(db, id, 'Text')).rejects.toThrow(core.PublishError)
  expect(await core.getPost(db, id)).toBeNull()
})

test('unpublish hides the post and publishing again keeps its address and date', async () => {
  const first = await core.publish(db, id, '# One')
  await core.unpublish(db, id)
  expect(await core.getPublished(db, 'one')).toBeNull()
  expect(await core.publish(db, id, '# Two')).toMatchObject({ slug: first.slug, date: first.date })
})

test('the list of addresses has only public posts and ignores drafts in its dates', async () => {
  await core.publish(db, id, '# One')
  await core.publish(db, id, '# One\n\nNew')
  await db.update(versions).set({ createdAt: new Date('2026-01-01') }).where(eq(versions.text, '# One'))
  await db.update(versions).set({ createdAt: new Date('2026-02-02') }).where(eq(versions.text, '# One\n\nNew'))
  await core.saveDraft(db, id, '# One\n\nDraft')
  await core.restoreVersion(db, id, (await core.listVersions(db, id)).at(-1)!.id)
  await core.saveDraft(db, randomUUID(), '# Draft')
  const [hidden, trashed] = [randomUUID(), randomUUID()]
  await core.publish(db, hidden, '# Hidden')
  await core.unpublish(db, hidden)
  await core.publish(db, trashed, '# Trashed')
  await core.remove(db, trashed)
  expect(await core.listAddresses(db)).toEqual([{ slug: 'one', changed: new Date('2026-02-02') }])
})

test('any version can be restored and no text is lost on the way', async () => {
  await core.publish(db, id, '# One\n\nFirst')
  await core.publish(db, id, '# One\n\nSecond')
  await core.saveDraft(db, id, '# One\n\nNever published')
  const first = (await core.listVersions(db, id)).at(-1)!
  expect(await core.restoreVersion(db, id, first.id)).toBe(true)
  expect((await core.getPost(db, id))!.draft).toBe('# One\n\nFirst')
  expect((await core.getPublished(db, 'one'))!.text).toBe('# One\n\nSecond')
  const all = await core.listVersions(db, id)
  expect(all.map((version) => [version.text.slice(7), version.wasPublic])).toEqual([
    ['Never published', false],
    ['Second', true],
    ['First', true],
  ])
  await core.restoreVersion(db, id, all[1]!.id)
  expect((await core.getPost(db, id))!.draft).toBe('# One\n\nSecond')
  expect(await core.listVersions(db, id)).toHaveLength(3)
})

test('a version of another post cannot be restored', async () => {
  const other = randomUUID()
  await core.publish(db, id, '# One')
  await core.publish(db, other, '# Other')
  const [version] = await core.listVersions(db, other)
  expect(await core.restoreVersion(db, id, version!.id)).toBe(false)
})

test('a deleted post leaves the blog and can come back', async () => {
  await core.publish(db, id, '# One')
  await core.remove(db, id)
  expect(await core.getPublished(db, 'one')).toBeNull()
  expect(await core.listAll(db)).toEqual([])
  expect(await core.saveDraft(db, id, '# Late save')).toBeNull()
  await core.restore(db, id)
  expect((await core.getPublished(db, 'one'))!.text).toBe('# One')
})

test('the trash is emptied after 30 days and images in use stay', async () => {
  await core.publish(db, id, '# One')
  for (const name of ['a', 'b']) await core.addImage(db, { postId: id, url: `/${name}.webp`, width: 1, height: 1, bytes: 1 })
  await core.saveDraft(db, randomUUID(), '# Two\n\n![](/b.webp)')
  await core.remove(db, id)
  expect(await core.emptyTrash(db)).toEqual([])
  expect(await core.emptyTrash(db, new Date(Date.now() + 31 * 86_400_000))).toEqual(['/a.webp'])
  expect(await db.select().from(posts).where(eq(posts.id, id))).toEqual([])
  expect(await db.select().from(versions)).toEqual([])
  expect(await db.select().from(images)).toEqual([])
})

test('two screens editing the same post never lose a text', async () => {
  expect(await core.saveDraft(db, id, 'start', 0)).toEqual({ revision: 1, conflict: false })
  expect(await core.saveDraft(db, id, 'phone', 1)).toEqual({ revision: 2, conflict: false })
  expect(await core.saveDraft(db, id, 'computer', 1)).toEqual({ revision: 3, conflict: true })
  expect((await core.getPost(db, id))!.draft).toBe('computer')
  expect((await core.listVersions(db, id)).map((version) => version.text)).toEqual(['phone'])
  expect(await core.publish(db, id, '# From the phone', 2)).toMatchObject({ revision: 4, conflict: true })
  expect((await core.listVersions(db, id)).map((version) => version.text)).toEqual(['# From the phone', 'computer', 'phone'])
})

test('saving the same text again changes nothing', async () => {
  await core.saveDraft(db, id, 'same', 0)
  expect(await core.saveDraft(db, id, 'same', 0)).toEqual({ revision: 1, conflict: false })
  expect(await core.listVersions(db, id)).toEqual([])
})
