import { createHmac } from 'node:crypto'
import { dayOf } from '@viegas/core/dates'
import { getDb } from '@viegas/core/db'
import { recordVisit } from '@viegas/core/visits'
import { deviceOf, isBot, isOwnPage, parseSeen, siteOf } from '../../../lib/visit'

const LARGEST = 32_000
const done = () => new Response(null, { status: 204 })

/**
 * Notes a page view and what the reader did on it.
 * The IP is never stored. It only goes into codes that change every day.
 */
export async function POST(request: Request) {
  const { headers } = request
  const agent = headers.get('user-agent') ?? ''
  if (isBot(agent) || !isOwnPage(headers)) return done()

  const body = await request.text()
  const seen = body.length > LARGEST ? null : parseSeen(body)
  if (!seen) return new Response(null, { status: 400 })

  const secret = process.env.SHARED_SECRET
  if (!secret) throw new Error('SHARED_SECRET is not set')
  const ip = headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? ''
  const today = dayOf(new Date())
  const hide = (...parts: string[]) => createHmac('sha256', secret).update([today, ...parts].join('\n')).digest('hex').slice(0, 20)

  const { referrer, ...rest } = seen
  await recordVisit(getDb(), {
    ...rest,
    visitor: hide('visitor', ip, agent),
    network: hide('network', ip),
    referrer: siteOf(referrer, headers.get('host')),
    country: headers.get('x-vercel-ip-country'),
    device: deviceOf(agent),
  })
  return done()
}
