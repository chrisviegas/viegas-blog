'use client'

import { useEffect } from 'react'
import type { Action } from '@viegas/core/visits'
import { MISSING, type Seen } from '../lib/visit'

const OWNER = 'owner'

function newId(): string {
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`
}

/** Links in the management app end in `?owner`. That browser is remembered, so his own visits are not counted. */
function isOwner(): boolean {
  try {
    const url = new URL(location.href)
    if (url.searchParams.has(OWNER)) {
      localStorage.setItem(OWNER, '1')
      url.searchParams.delete(OWNER)
      history.replaceState(history.state, '', url)
    }
    return localStorage.getItem(OWNER) === '1'
  } catch {
    return false
  }
}

function seenDepth(): number {
  const page = document.documentElement
  return Math.min(100, (100 * (scrollY + innerHeight)) / page.scrollHeight)
}

/** What was pressed: the address of a link, or the text of a button. */
function nameOf(pressed: Element): string {
  if (!(pressed instanceof HTMLAnchorElement)) return pressed.textContent
  return pressed.host === location.host ? pressed.pathname : pressed.href
}

/** Follows one page view: when it opens, what is clicked or copied, how far it is read and for how long. */
function follow(): () => void {
  const listeners = new AbortController()
  const { signal } = listeners
  let view = newId()
  let depth = 0
  let visible = 0
  let since: number | null = null
  let actions: Action[] = []

  const send = () => {
    const seconds = (visible + (since === null ? 0 : performance.now() - since)) / 1000
    const missing = document.getElementById(MISSING) !== null
    const seen: Seen = { view, path: location.pathname, missing, referrer: document.referrer, seconds, depth, actions }
    navigator.sendBeacon('/api/seen', JSON.stringify(seen))
    actions = []
  }
  const show = () => {
    if (since !== null) return
    since = performance.now()
    depth = Math.max(depth, seenDepth())
  }
  const hide = () => {
    if (since === null) return
    visible += performance.now() - since
    since = null
    send()
  }
  const start = () => {
    if (document.visibilityState !== 'visible') return
    show()
    send()
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hide()
    else if (visible === 0) start()
    else show()
  }, { signal })
  addEventListener('pagehide', hide, { signal })
  addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    view = newId()
    visible = depth = 0
    since = null
    start()
  }, { signal })
  addEventListener('scroll', () => { depth = Math.max(depth, seenDepth()) }, { passive: true, signal })
  const click = (event: MouseEvent) => {
    if (event.button > 1) return
    const pressed = event.target instanceof Element && event.target.closest('a, summary, button')
    if (pressed) actions.push({ kind: 'click', target: nameOf(pressed) })
  }
  addEventListener('click', click, { capture: true, signal })
  addEventListener('auxclick', click, { capture: true, signal })
  addEventListener('copy', () => {
    const target = getSelection()?.toString().trim().slice(0, 80)
    if (target) actions.push({ kind: 'copy', target })
  }, { signal })

  start()
  return () => listeners.abort()
}

export function Tracker() {
  useEffect(() => (isOwner() ? undefined : follow()), [])
  return null
}
