import type { Step, Trace } from '@viegas/core/visits'
import { expect, test } from 'vitest'
import {
  formatClock,
  formatHeadline,
  formatTrace,
  pageName,
  pageSummary,
  plural,
  traceSteps,
  traceSummary,
  traceWho,
} from '../lib/trace'

const titles = new Map([
  ['/one-sqlite-file', 'One SQLite file and a nightly backup'],
  ['/hello-world', 'Hello, world'],
])

const step = (more: Partial<Step>): Step => ({
  kind: 'view',
  target: '/',
  seconds: 0,
  depth: 0,
  at: new Date('2026-12-26T17:05:00Z'),
  ...more,
})

test('singulars and plurals read naturally', () => {
  expect(plural(0, 'view')).toBe('0 views')
  expect(plural(1, 'view')).toBe('1 view')
  expect(plural(412, 'view')).toBe('412 views')
  expect(formatHeadline(1, 1)).toBe('1 view from 1 reader in the last 30 days.')
  expect(formatHeadline(412, 238)).toBe('412 views from 238 readers in the last 30 days.')
  expect(traceSummary([step({ seconds: 60 })])).toBe('1 page, 1 minute')
  expect(traceSummary([step({ seconds: 1 })])).toBe('1 page, 1 second')
  expect(traceSummary([step({ seconds: 0 })])).toBe('1 page')
  expect(traceSummary([step({ seconds: 180 }), step({ seconds: 180 }), step({ kind: 'click', target: 'https://a.com' })])).toBe(
    '2 pages, 6 minutes',
  )
})

test('page names and summaries handle fixed routes, posts and zero time', () => {
  expect(pageName('/', titles)).toBe('Home page')
  expect(pageName('/rss.xml', titles)).toBe('RSS')
  expect(pageName('/one-sqlite-file', titles)).toBe('One SQLite file and a nightly backup')
  expect(pageName('/something-else', titles)).toBe('/something-else')
  expect(pageSummary({ seconds: 180, finished: 71 })).toBe('3 minutes on average, 71% read to the end')
  expect(pageSummary({ seconds: 0, finished: 40 })).toBe('40% read to the end')
})

test('who line leaves out unknown parts and turns codes into country names', () => {
  expect(traceWho({ device: 'phone', country: 'BR', referrer: 'news.ycombinator.com' })).toBe(
    'Phone in Brazil, from news.ycombinator.com',
  )
  expect(traceWho({ device: 'computer', country: null, referrer: 'github.com' })).toBe('Computer, from github.com')
  expect(traceWho({ device: 'tablet', country: 'US', referrer: null })).toBe('Tablet in United States')
  expect(traceWho({ device: 'phone', country: 'XX', referrer: null })).toBe('Phone')
  expect(traceWho({ device: 'phone', country: 'ZZ', referrer: null })).toBe('Phone')
  expect(traceWho({ device: 'phone', country: 'T1', referrer: null })).toBe('Phone')
  expect(traceWho({ device: '', country: 'BR', referrer: null })).toBe('Reader in Brazil')
  expect(traceWho({ device: 'unknown', country: null, referrer: null })).toBe('Reader')
})

test('clock formats HH:MM in São Paulo time', () => {
  expect(formatClock(new Date('2026-12-26T03:05:00Z'))).toBe('00:05')
  expect(formatClock(new Date('2026-12-26T12:05:00Z'))).toBe('09:05')
  expect(formatClock(new Date('2026-12-26T17:05:00Z'))).toBe('14:05')
})

test('internal click followed by opening that same page is skipped', () => {
  const lines = traceSteps(
    [
      step({ target: '/', seconds: 40, depth: 60 }),
      step({ kind: 'click', target: '/one-sqlite-file' }),
      step({ target: '/one-sqlite-file', seconds: 120, depth: 90 }),
      step({ kind: 'click', target: '/rss.xml' }),
      step({ kind: 'click', target: 'https://github.com/chrisviegas' }),
    ],
    titles,
  )
  expect(lines.map(({ text, detail }) => [text, detail])).toEqual([
    ['Opened Home page', '40 seconds, read 60%'],
    ['Opened One SQLite file and a nightly backup', '2 minutes, read to the end'],
    ['Clicked RSS', null],
    ['Clicked github.com/chrisviegas', null],
  ])
})

test('missing page, copied text and zero-second views format cleanly', () => {
  const trace: Trace = {
    visitor: 'v1',
    device: 'phone',
    country: 'br',
    referrer: null,
    at: new Date('2026-12-26T17:10:00Z'),
    steps: [
      step({ target: '/hello-world', seconds: 0, depth: 95, at: new Date('2026-12-26T17:05:00Z') }),
      step({ kind: 'copy', target: 'sqlite3 pila.db', at: new Date('2026-12-26T17:06:00Z') }),
      step({ kind: 'click', target: '/nope', at: new Date('2026-12-26T17:07:00Z') }),
      step({ kind: 'missing', target: '/nope', at: new Date('2026-12-26T17:07:00Z') }),
      step({ kind: 'copy', target: 'line 1\n  line 2', at: new Date('2026-12-26T17:10:00Z') }),
    ],
  }
  const formatted = formatTrace(trace, titles)
  expect(formatted.who).toBe('Phone in Brazil')
  expect(formatted.summary).toBe('2 pages')
  expect(formatted.lines.map(({ time, text, detail }) => [time, text, detail])).toEqual([
    ['14:05', 'Opened Hello, world', null],
    ['14:06', 'Copied "sqlite3 pila.db"', null],
    ['14:07', 'Found nothing at /nope', null],
    ['14:10', 'Copied "line 1 line 2"', null],
  ])
})
