import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { addImage, emptyTrash } from '../src/posts.ts'
import * as core from '../src/projects.ts'
import { testDb } from './db.ts'

const db = testDb()
const later = new Date(Date.now() + 31 * 86_400_000)
const project = (name: string, more = {}) => ({ id: randomUUID(), name, about: '', link: null, repo: null, image: null, ...more })
const names = async () => (await core.listProjects(db)).map(({ name }) => name)
const upload = (url: string) => addImage(db, { postId: null, url, width: 1, height: 1, bytes: 1 })

test('a new project goes last, and saving it again changes it in place', async () => {
  const one = project(' One ', { about: 'First\n thing. ', link: 'one.dev', repo: 'github.com/me/one' })
  await core.saveProject(db, one)
  await core.saveProject(db, project('Two'))
  expect((await core.listProjects(db))[0]).toEqual({ ...one, name: 'One', about: 'First thing.', link: 'https://one.dev', repo: 'https://github.com/me/one' })
  await core.saveProject(db, { ...one, name: 'Uno' })
  expect(await names()).toEqual(['Uno', 'Two'])
})

test('projects move up one place at a time', async () => {
  const [one, two, three] = ['One', 'Two', 'Three'].map((name) => project(name))
  for (const each of [one!, two!, three!]) await core.saveProject(db, each)
  await core.moveProjectUp(db, three!.id)
  expect(await names()).toEqual(['One', 'Three', 'Two'])
  await core.moveProjectUp(db, one!.id)
  expect(await names()).toEqual(['One', 'Three', 'Two'])
})

test('a deleted project can come back to its place', async () => {
  const one = project('One')
  await core.saveProject(db, one)
  await core.saveProject(db, project('Two'))
  await core.removeProject(db, one.id)
  expect(await names()).toEqual(['Two'])
  expect((await core.getProject(db, one.id))!.deleted).toBe(true)
  await core.restoreProject(db, one.id)
  expect(await names()).toEqual(['One', 'Two'])
})

test('a project needs a name, a real link and an uploaded image', async () => {
  await expect(core.saveProject(db, project(' '))).rejects.toThrow(core.ProjectError)
  await expect(core.saveProject(db, project('One', { image: '/other.webp' }))).rejects.toThrow(core.ProjectError)
  await expect(core.saveProject(db, project('One', { link: 'word' }))).rejects.toThrow('website link')
  await expect(core.saveProject(db, project('One', { repo: 'word' }))).rejects.toThrow('repo link')
  for (const link of ['javascript:alert(1)', 'not a link', 'word', 'https://']) {
    expect(() => core.readLink(link), link).toThrow(core.ProjectError)
  }
  expect(core.readLink('  ')).toBe(null)
  expect(core.readLink('http://a.dev/x?y=1')).toBe('http://a.dev/x?y=1')
})

test('project images are cleaned up a month after nothing uses them', async () => {
  for (const url of ['/used.webp', '/replaced.webp', '/deleted.webp']) await upload(url)
  await core.saveProject(db, project('One', { image: '/used.webp' }))
  const two = project('Two', { image: '/deleted.webp' })
  await core.saveProject(db, two)
  await core.removeProject(db, two.id)
  expect(await emptyTrash(db)).toEqual([])
  expect((await emptyTrash(db, later)).sort()).toEqual(['/deleted.webp', '/replaced.webp'])
  expect(await core.getProject(db, two.id)).toBe(null)
  expect(await emptyTrash(db, later)).toEqual([])
})
