import type { Action } from '@viegas/core/visits'

/** What the browser says about an open page. Sent when it opens and again when the reader leaves. */
export type Seen = {
  view: string
  path: string
  missing: boolean
  referrer: string
  seconds: number
  depth: number
  actions: Action[]
}

/** Id of the element that only the "page not found" page has. */
export const MISSING = 'missing'

const isId = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0
const clean = (text: string, size: number) => text.replaceAll('\0', '').slice(0, size)
const amount = (value: unknown, most: number) => (Number.isFinite(value) ? Math.round(Math.min(Math.max(value as number, 0), most)) : 0)

/** Checks a message from the browser, which could be anything. Null when it makes no sense. */
export function parseSeen(body: string): Seen | null {
  let data: Partial<Record<keyof Seen, unknown>> | null
  try {
    data = JSON.parse(body)
  } catch {
    return null
  }
  if (!data || !isId(data.view) || !isText(data.path) || !data.path.startsWith('/')) return null
  const actions = (Array.isArray(data.actions) ? data.actions : [])
    .filter((action): action is Action => (action?.kind === 'click' || action?.kind === 'copy') && isText(action.target))
    .slice(0, 50)
    .map(({ kind, target }) => ({ kind, target: clean(target, 300) }))
  return {
    view: data.view,
    path: clean(data.path, 200),
    missing: data.missing === true,
    referrer: isText(data.referrer) ? clean(data.referrer, 500) : '',
    seconds: amount(data.seconds, 86_400),
    depth: amount(data.depth, 100),
    actions,
  }
}

/** The site behind an address: `news.ycombinator.com`. Null for the blog itself. */
export function siteOf(referrer: string, ownHost: string | null): string | null {
  if (!URL.canParse(referrer)) return null
  const { protocol, host } = new URL(referrer)
  return protocol.startsWith('http') && host !== ownHost ? host.replace(/^www\./, '') : null
}

/** `phone`, `tablet` or `computer`. */
export function deviceOf(agent: string): string {
  if (/iPad|Tablet|Android(?!.*Mobile)/i.test(agent)) return 'tablet'
  return /Mobi|iPhone|Android/i.test(agent) ? 'phone' : 'computer'
}

/** Programs that open pages on their own. */
export function isBot(agent: string): boolean {
  return !agent || /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor|curl|wget|python|externalhit/i.test(agent)
}

/** Whether a request was sent by a page of this blog. Browsers always say where a POST comes from. */
export function isOwnPage(headers: Headers): boolean {
  const site = headers.get('sec-fetch-site')
  if (site) return site === 'same-origin'
  const origin = headers.get('origin') ?? ''
  return URL.canParse(origin) && new URL(origin).host === headers.get('host')
}
