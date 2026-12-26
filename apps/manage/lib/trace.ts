import { formatDuration } from '@viegas/core/dates'
import type { PageStats, Step, Trace } from '@viegas/core/visits'

const FINISHED = 90
const FIXED_PAGES = new Map([
  ['/', 'Home page'],
  ['/rss.xml', 'RSS'],
])

const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const regions = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' })

export type TraceLine = { time: string; at: Date; text: string; detail: string | null }
export type FormattedTrace = { visitor: string; who: string; summary: string; at: Date; lines: TraceLine[] }

/** `HH:MM` in São Paulo time. */
export function formatClock(date: Date): string {
  return clock.format(date)
}

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

export function formatHeadline(views: number, readers: number): string {
  return `${plural(views, 'view')} from ${plural(readers, 'reader')} in the last 30 days.`
}

export function pageName(path: string, titles: ReadonlyMap<string, string>): string {
  return FIXED_PAGES.get(path) ?? titles.get(path) ?? path
}

export function pageSummary(page: Pick<PageStats, 'seconds' | 'finished'>): string {
  const finished = `${page.finished}% read to the end`
  return page.seconds > 0 ? `${formatDuration(page.seconds)} on average, ${finished}` : finished
}

function countryName(code: string | null): string | null {
  if (!code) return null
  const upper = code.trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(upper) || upper === 'XX' || upper === 'ZZ') return null
  try {
    return regions.of(upper) ?? null
  } catch {
    return null
  }
}

function deviceLabel(device: string): string | null {
  const clean = device.trim().toLowerCase()
  if (!clean || clean === 'unknown') return null
  return clean[0]!.toUpperCase() + clean.slice(1)
}

export function traceWho(trace: Pick<Trace, 'device' | 'country' | 'referrer'>): string {
  const who = deviceLabel(trace.device) ?? 'Reader'
  const country = countryName(trace.country)
  const where = country ? `${who} in ${country}` : who
  const referrer = trace.referrer?.trim() || null
  return referrer ? `${where}, from ${referrer}` : where
}

export function traceSummary(steps: readonly Step[]): string {
  const pages = steps.filter((step) => step.kind === 'view' || step.kind === 'missing')
  const seconds = pages.reduce((sum, step) => sum + step.seconds, 0)
  const count = plural(pages.length, 'page')
  return seconds > 0 ? `${count}, ${formatDuration(seconds)}` : count
}

function formatLink(target: string): string {
  const short = target.replace(/^https?:\/\//i, '').replace(/\/$/, '')
  return short || target
}

function viewDetail(seconds: number, depth: number): string | null {
  if (seconds <= 0) return null
  const time = formatDuration(seconds)
  if (depth >= FINISHED) return `${time}, read to the end`
  return depth > 0 ? `${time}, read ${depth}%` : time
}

/** A click on a page of the blog is omitted when the very next step opens that same page. */
function isSkippedClick(step: Step, next: Step | undefined): boolean {
  return (
    step.kind === 'click' &&
    step.target.startsWith('/') &&
    next !== undefined &&
    (next.kind === 'view' || next.kind === 'missing') &&
    next.target === step.target
  )
}

function formatStep(step: Step, titles: ReadonlyMap<string, string>): TraceLine {
  const time = formatClock(step.at)
  if (step.kind === 'view') {
    return { time, at: step.at, text: `Opened ${pageName(step.target, titles)}`, detail: viewDetail(step.seconds, step.depth) }
  }
  if (step.kind === 'missing') {
    return { time, at: step.at, text: `Found nothing at ${step.target}`, detail: null }
  }
  if (step.kind === 'copy') {
    const copied = step.target.replace(/\s+/g, ' ').trim()
    return { time, at: step.at, text: `Copied "${copied}"`, detail: null }
  }
  const target = step.target.startsWith('/') ? pageName(step.target, titles) : formatLink(step.target)
  return { time, at: step.at, text: `Clicked ${target}`, detail: null }
}

export function traceSteps(steps: readonly Step[], titles: ReadonlyMap<string, string>): TraceLine[] {
  const lines: TraceLine[] = []
  for (let index = 0; index < steps.length; index++) {
    const step = steps[index]!
    if (isSkippedClick(step, steps[index + 1])) continue
    lines.push(formatStep(step, titles))
  }
  return lines
}

export function formatTrace(trace: Trace, titles: ReadonlyMap<string, string>): FormattedTrace {
  return {
    visitor: trace.visitor,
    who: traceWho(trace),
    summary: traceSummary(trace.steps),
    at: trace.at,
    lines: traceSteps(trace.steps, titles),
  }
}
