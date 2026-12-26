import { and, asc, count, countDistinct, desc, eq, gte, inArray, sql } from 'drizzle-orm'
import type { Db } from './db.ts'
import { actions, views } from './schema.ts'

const VIEWS_PER_HOUR = 600
const ACTIONS_PER_VIEW = 200
const FINISHED = 90

export type Action = { kind: 'click' | 'copy'; target: string }
export type Visit = {
  view: string
  visitor: string
  network: string
  path: string
  missing: boolean
  referrer: string | null
  country: string | null
  device: string
  seconds: number
  depth: number
  actions: Action[]
}

/**
 * Saves a page view, or adds to it when the page sends news about the same view.
 * Ignores a connection that opens far more pages than people would.
 */
export async function recordVisit(db: Db, visit: Visit): Promise<void> {
  const { view, actions: done, ...row } = visit
  const lastHour = gte(views.at, new Date(Date.now() - 3_600_000))
  const [recent] = await db.select({ total: count() }).from(views).where(and(eq(views.network, row.network), lastHour))
  if (recent!.total >= VIEWS_PER_HOUR) return
  await db
    .insert(views)
    .values({ id: view, ...row })
    .onConflictDoUpdate({
      target: views.id,
      set: {
        seconds: sql`greatest(${views.seconds}, excluded.seconds)`,
        depth: sql`greatest(${views.depth}, excluded.depth)`,
      },
    })
  if (!done.length) return
  const [known] = await db.select({ total: count() }).from(actions).where(eq(actions.viewId, view))
  const fitting = done.slice(0, Math.max(0, ACTIONS_PER_VIEW - known!.total))
  if (fitting.length) await db.insert(actions).values(fitting.map((action) => ({ viewId: view, ...action })))
}

/** How many times each page was opened, by address. */
export async function countViews(db: Db): Promise<Map<string, number>> {
  const rows = await db.select({ path: views.path, total: count() }).from(views).where(eq(views.missing, false)).groupBy(views.path)
  return new Map(rows.map((row) => [row.path, row.total]))
}

export type PageStats = { path: string; views: number; seconds: number; finished: number }
export type Step = { kind: 'view' | 'missing' | Action['kind']; target: string; seconds: number; depth: number; at: Date }
export type Trace = { visitor: string; country: string | null; device: string; referrer: string | null; at: Date; steps: Step[] }
export type Report = {
  views: number
  readers: number
  pages: PageStats[]
  referrers: { site: string; readers: number }[]
  missing: { path: string; views: number }[]
  traces: Trace[]
}

/** Everything the Visits screen shows about the last days. */
export async function reportVisits(db: Db, days = 30, traceLimit = 40): Promise<Report> {
  const recent = gte(views.at, new Date(Date.now() - days * 86_400_000))
  const found = and(recent, eq(views.missing, false))
  const readers = countDistinct(views.visitor)
  const [[totals], pages, referrers, missing, traces] = await Promise.all([
    db.select({ views: count(), readers }).from(views).where(found),
    db
      .select({
        path: views.path,
        views: count(),
        seconds: sql<number>`coalesce(avg(nullif(${views.seconds}, 0)), 0)::int`,
        finished: sql<number>`(100.0 * count(*) filter (where ${views.depth} >= ${FINISHED}) / count(*))::int`,
      })
      .from(views)
      .where(found)
      .groupBy(views.path)
      .orderBy(desc(count()), views.path),
    db
      .select({ site: sql<string>`${views.referrer}`, readers })
      .from(views)
      .where(and(recent, sql`${views.referrer} is not null`))
      .groupBy(views.referrer)
      .orderBy(desc(readers), views.referrer)
      .limit(10),
    db
      .select({ path: views.path, views: count() })
      .from(views)
      .where(and(recent, eq(views.missing, true)))
      .groupBy(views.path)
      .orderBy(desc(count()), views.path)
      .limit(10),
    traceVisitors(db, traceLimit),
  ])
  return { ...totals!, pages, referrers, missing, traces }
}

/** What the latest readers did, step by step. */
async function traceVisitors(db: Db, limit: number): Promise<Trace[]> {
  const last = sql<Date>`max(${views.at})`
  const latest = await db.select({ visitor: views.visitor }).from(views).groupBy(views.visitor).orderBy(desc(last)).limit(limit)
  const visitors = latest.map((row) => row.visitor)
  if (!visitors.length) return []
  const seen = await db.select().from(views).where(inArray(views.visitor, visitors)).orderBy(asc(views.at))
  const done = await db
    .select({ viewId: actions.viewId, kind: actions.kind, target: actions.target, at: actions.at })
    .from(actions)
    .innerJoin(views, eq(actions.viewId, views.id))
    .where(inArray(views.visitor, visitors))
    .orderBy(asc(actions.id))
  const doneIn = Map.groupBy(done, (action) => action.viewId)
  const byVisitor = Map.groupBy(seen, (view) => view.visitor)
  return visitors.map((visitor) => {
    const pages = byVisitor.get(visitor)!
    const first = pages[0]!
    const steps = pages.flatMap((page): Step[] => [
      { kind: page.missing ? 'missing' : 'view', target: page.path, seconds: page.seconds, depth: page.depth, at: page.at },
      ...(doneIn.get(page.id) ?? []).map(({ kind, target, at }) => ({ kind, target, at, seconds: 0, depth: 0 })),
    ])
    const referrer = pages.find((page) => page.referrer)?.referrer ?? null
    return { visitor, country: first.country, device: first.device, referrer, at: pages.at(-1)!.at, steps }
  })
}
