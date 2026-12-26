'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { DraftSaver, unsavedCopy, type Saved, type SaveState, type Store } from '../../../lib/draft'
import { failureOf } from '../../../lib/failure'
import { newest, remember, type Known } from '../../../lib/known'
import { publishPost } from '../../actions'

export type DraftProps = Known & {
  id: string
  blog: string
}

const KEEPALIVE_LIMIT = 60_000

/** A copy of the draft in this browser. Private windows may refuse to store it, and that is fine. */
function browserStore(id: string): Store {
  const key = `draft:${id}`
  const quietly = <T,>(work: () => T): T | null => {
    try {
      return work()
    } catch {
      return null
    }
  }
  return {
    read: () => quietly(() => JSON.parse(localStorage.getItem(key) ?? 'null')),
    write: (copy) => void quietly(() => localStorage.setItem(key, JSON.stringify(copy))),
    clear: () => void quietly(() => localStorage.removeItem(key)),
  }
}

async function sendDraft(id: string, text: string, base: number): Promise<Saved | number> {
  const body = new Blob([text], { type: 'text/plain' })
  const response = await fetch(`/api/posts/${id}/draft?base=${base}`, { method: 'PUT', body, keepalive: body.size < KEEPALIVE_LIMIT })
  return response.ok ? response.json() : response.status
}

const problems: Partial<Record<SaveState, ReactNode>> = {
  failed: 'Not saved yet. Trying again.',
  locked: <>Your session ended. <a href="/enter" target="_blank">Enter the code</a> to keep saving.</>,
  gone: "This post is in the trash. What you write now isn't saved.",
}

/**
 * Saves, publishes and leaves for the editor of a post. `open` runs once with the text to edit and returns how to
 * close the editor. New props do not open it again, because the editor owns the text from then on.
 */
export function useDraft(given: DraftProps, open: (text: string) => () => void) {
  const [props] = useState(() => newest(given.id, given))
  const { id, blog } = props
  const router = useRouter()
  const saver = useRef<DraftSaver>(null)
  const pending = useRef<Promise<unknown>>(Promise.resolve())
  const [text, setText] = useState(props.draft)
  const [live, setLive] = useState({ text: props.published, date: props.publishedAt, link: props.link })
  const [hasVersions, setHasVersions] = useState(props.hasVersions)
  const [saving, setSaving] = useState<SaveState>('saved')
  const [busyWith, setBusyWith] = useState(0)
  const [publishing, setPublishing] = useState(false)
  const [message, setMessage] = useState('')
  const [changedElsewhere, setChangedElsewhere] = useState(false)

  useEffect(() => {
    const store = browserStore(id)
    const draft = new DraftSaver({
      text: props.draft,
      revision: props.revision,
      store,
      send: (latest, base) => sendDraft(id, latest, base),
      report: setSaving,
      onSaved: (saved, revision) => remember(id, props, { draft: saved, revision }),
      onConflict: () => {
        setChangedElsewhere(true)
        setHasVersions(true)
        remember(id, props, { hasVersions: true })
      },
    })
    saver.current = draft
    const kept = unsavedCopy(store, props.draft)
    if (kept) {
      setText(kept.text)
      draft.resume(kept)
    }
    const close = open(kept?.text ?? props.draft)
    const hide = () => document.visibilityState === 'hidden' && void draft.flush()
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      void draft.flush().then(() => router.refresh())
      draft.stop()
      close()
    }
  }, [id])

  const unsaved = saving === 'failed' || saving === 'locked' || busyWith > 0
  useEffect(() => {
    if (!unsaved) return
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    addEventListener('beforeunload', ask)
    return () => removeEventListener('beforeunload', ask)
  }, [unsaved])

  const change = (latest: string) => {
    setText(latest)
    setMessage('')
    saver.current?.change(latest)
  }

  /** Work that still has to change the text, such as an upload. Publishing and leaving wait for it. */
  const busy = (work: Promise<unknown>) => {
    setBusyWith((count) => count + 1)
    const done = work.catch(() => {}).finally(() => setBusyWith((count) => count - 1))
    pending.current = Promise.all([pending.current, done])
  }

  /** Leaves only after the text is saved, so the next page shows it. */
  const leaveTo = async (path: string) => {
    const done = pending.current.then(() => saver.current?.flush())
    await Promise.race([done, new Promise((resolve) => setTimeout(resolve, busyWith ? 15_000 : 2_000))])
    router.push(path)
  }

  const publish = async () => {
    setPublishing(true)
    setMessage('')
    try {
      const { text: sent, result } = await saver.current!.publish((latest, base) => publishPost(id, latest, base))
      if ('error' in result) return setMessage(result.error)
      const link = new URL(blog)
      link.pathname = `/${result.slug}`
      const date = new Date(result.date)
      setLive({ text: sent, date, link: link.href })
      setHasVersions(true)
      remember(id, props, { published: sent, publishedAt: date, link: link.href, hasVersions: true })
      if (!result.refreshed) setMessage('Published. The blog did not answer, so it may take up to an hour to show.')
    } catch (error) {
      setMessage(failureOf(error, "It wasn't published. Try again."))
    } finally {
      setPublishing(false)
    }
  }

  return {
    id,
    text,
    live,
    hasVersions,
    isLive: live.text === text,
    waiting: publishing || busyWith > 0,
    problem: problems[saving],
    message,
    changedElsewhere,
    closeElsewhere: () => setChangedElsewhere(false),
    say: setMessage,
    flush: () => void saver.current?.flush(),
    change,
    busy,
    leaveTo,
    publish,
  }
}

export type Draft = ReturnType<typeof useDraft>

function Note({ draft, onClose }: { draft: Draft; onClose?: () => void }) {
  if (draft.problem) return draft.problem
  if (draft.message) return draft.message
  const close = () => {
    draft.closeElsewhere()
    onClose?.()
  }
  return (
    <>
      Another screen also changed this post. That text is in Versions.
      <button type="button" onClick={close}>OK</button>
    </>
  )
}

/** The line on top of an editor, and its messages. `children` go before the Publish button. */
export function DraftBar({ draft, children, onClose }: { draft: Draft; children?: ReactNode; onClose?: () => void }) {
  const { id, live, isLive } = draft
  const leave = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return
    event.preventDefault()
    void draft.leaveTo(event.currentTarget.pathname)
  }
  const label = isLive ? 'Published' : live.text === null ? 'Publish' : 'Update'
  const hasNote = draft.problem || draft.message || draft.changedElsewhere
  return (
    <>
      <nav className="bar">
        <a href="/" onClick={leave}>Posts</a>
        {draft.hasVersions && <a className="versions" href={`/write/${id}/versions`} onClick={leave}>Versions</a>}
        <div className="bar-end">
          {isLive && live.link && (
            <a className="view" href={live.link} target="_blank" rel="noopener">View post</a>
          )}
          {children}
          <button type="button" className="pill publish" disabled={isLive || draft.waiting} onClick={draft.publish}>
            <span key={label}>{label}</span>
          </button>
        </div>
      </nav>
      <div className="toast" role="status">{hasNote && <p><Note draft={draft} onClose={onClose} /></p>}</div>
    </>
  )
}
