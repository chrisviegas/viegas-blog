import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { views } from '../src/schema.ts'
import { countViews, recordVisit, reportVisits, type Visit } from '../src/visits.ts'
import { testDb } from './db.ts'

const db = testDb()

const visit = (more: Partial<Visit>): Visit => ({
  view: randomUUID(),
  visitor: 'ana',
  network: 'home',
  path: '/one',
  missing: false,
  referrer: null,
  country: 'BR',
  device: 'phone',
  seconds: 0,
  depth: 0,
  actions: [],
  ...more,
})

test('news about the same page adds to one view', async () => {
  const first = visit({ referrer: 'news.ycombinator.com' })
  await recordVisit(db, first)
  await recordVisit(db, { ...first, seconds: 60, depth: 95, actions: [{ kind: 'click', target: 'https://github.com' }] })
  await recordVisit(db, { ...first, seconds: 40, depth: 10 })
  const report = await reportVisits(db)
  expect(report).toMatchObject({ views: 1, readers: 1, referrers: [{ site: 'news.ycombinator.com', readers: 1 }] })
  expect(report.pages).toEqual([{ path: '/one', views: 1, seconds: 60, finished: 100 }])
  expect(report.traces[0]!.steps.map((step) => [step.kind, step.target])).toEqual([
    ['view', '/one'],
    ['click', 'https://github.com'],
  ])
})

test('each reader has one trace, latest first', async () => {
  const now = Date.now()
  const at = (minutes: number) => new Date(now - minutes * 60_000)
  const row = (visitor: string, path: string, minutes: number) => ({ id: randomUUID(), visitor, network: 'home', path, device: 'phone', at: at(minutes) })
  await db.insert(views).values([row('ana', '/', 30), row('bia', '/', 20), row('ana', '/one', 10)])
  const { traces, readers, views: total } = await reportVisits(db)
  expect([total, readers]).toEqual([3, 2])
  expect(traces.map((trace) => [trace.visitor, trace.steps.map((step) => step.target)])).toEqual([
    ['ana', ['/', '/one']],
    ['bia', ['/']],
  ])
})

test('pages that do not exist are listed apart', async () => {
  await recordVisit(db, visit({ path: '/nope', missing: true }))
  const report = await reportVisits(db)
  expect(report.views).toBe(0)
  expect(report.missing).toEqual([{ path: '/nope', views: 1 }])
  expect((await countViews(db)).size).toBe(0)
})

test('one connection cannot flood the table by changing its browser name', async () => {
  const row = () => ({ id: randomUUID(), visitor: randomUUID(), network: 'home', path: '/', device: 'phone' })
  await db.insert(views).values(Array.from({ length: 600 }, row))
  await recordVisit(db, visit({}))
  expect((await countViews(db)).get('/one')).toBeUndefined()
})

test('one view cannot collect endless actions', async () => {
  const first = visit({ actions: Array.from({ length: 50 }, () => ({ kind: 'click' as const, target: '/two' })) })
  for (let n = 0; n < 6; n++) await recordVisit(db, first)
  expect((await reportVisits(db)).traces[0]!.steps).toHaveLength(201)
})
