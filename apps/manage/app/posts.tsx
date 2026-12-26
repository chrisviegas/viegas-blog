'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type { State } from '@viegas/core/posts'
import { ThemePicker } from '@viegas/core/theme-picker'
import { Section } from '@viegas/core/ui'
import { failureOf } from '../lib/failure'
import { forget } from '../lib/known'
import { DELAYED } from '../lib/results'
import { deletePost, undoDelete, unpublishPost } from './actions'
import './posts.css'

export type PostRow = {
  id: string
  title: string
  summary: string
  state: State
  dateLabel: string
  isoDate: string
  views: number
  blogHref: string | null
}

type Notice = {
  key: number
  text: string
  undoId?: string
}

const formatViews = (count: number) => `${count} ${count === 1 ? 'view' : 'views'}`

function withRefresh(text: string, refreshed: boolean): string {
  return refreshed ? text : `${text} ${DELAYED}`
}

export function Posts({ drafts, published }: { drafts: PostRow[]; published: PostRow[] }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [busy, setBusy] = useState<Set<string>>(() => new Set())
  const [undoing, setUndoing] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const counter = useRef(0)

  const show = (text: string, undoId?: string) => {
    counter.current += 1
    setNotice({ key: counter.current, text, undoId })
  }

  const setRowBusy = (id: string, active: boolean) => {
    setBusy((current) => {
      const next = new Set(current)
      if (active) next.add(id)
      else next.delete(id)
      return next
    })
  }

  useEffect(() => {
    if (!openId) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenId(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [openId])

  const handleUnpublish = async (post: PostRow) => {
    setNotice(null)
    setOpenId((current) => (current === post.id ? null : current))
    setRowBusy(post.id, true)
    try {
      const { refreshed } = await unpublishPost(post.id)
      forget(post.id)
      show(withRefresh(`"${post.title}" is off the blog.`, refreshed))
    } catch (error) {
      show(failureOf(error))
    } finally {
      setRowBusy(post.id, false)
    }
  }

  const handleDelete = async (post: PostRow) => {
    setNotice(null)
    setOpenId((current) => (current === post.id ? null : current))
    setRowBusy(post.id, true)
    try {
      const { refreshed } = await deletePost(post.id)
      forget(post.id)
      show(withRefresh(`Deleted "${post.title}".`, refreshed), post.id)
    } catch (error) {
      show(failureOf(error))
    } finally {
      setRowBusy(post.id, false)
    }
  }

  const handleUndo = async (id: string) => {
    setUndoing(true)
    try {
      const { refreshed } = await undoDelete(id)
      forget(id)
      if (refreshed) setNotice(null)
      else show(DELAYED)
    } catch (error) {
      show(failureOf(error))
    } finally {
      setUndoing(false)
    }
  }

  const toggle = (id: string) => {
    setOpenId((current) => (current === id ? null : id))
  }

  const renderRow = (post: PostRow) => {
    const isBusy = busy.has(post.id)
    const isOpen = openId === post.id
    const isPublished = post.state !== 'draft'
    const sub = post.state === 'changed' ? 'Has changes' : post.views > 0 ? formatViews(post.views) : null

    return (
      <li key={post.id} className="row post-row" data-open={isOpen || undefined}>
        <Link className="row-link post-main" href={`/write/${post.id}`}>
          <span className="row-title">{post.title}</span>
          {post.summary && <span className="row-summary">{post.summary}</span>}
        </Link>
        <div className="post-meta">
          <time className="row-date" dateTime={post.isoDate}>{post.dateLabel}</time>
          {sub && <span className="post-sub">{sub}</span>}
        </div>
        <div className="post-controls">
          <div className="post-actions">
            {post.blogHref && (
              <a href={post.blogHref} target="_blank" rel="noopener noreferrer">View</a>
            )}
            {isPublished && (
              <button type="button" onClick={() => void handleUnpublish(post)} disabled={isBusy}>Unpublish</button>
            )}
            <button type="button" onClick={() => void handleDelete(post)} disabled={isBusy}>Delete</button>
          </div>
          <button
            type="button"
            className="post-more"
            aria-label={`More for ${post.title}`}
            aria-expanded={isOpen}
            onClick={() => toggle(post.id)}
            disabled={isBusy}
          >
            More
          </button>
        </div>
      </li>
    )
  }

  return (
    <>
      <header className="bar">
        <div className="bar-end">
          <Link href="/projects">Projects</Link>
          <Link href="/visits">Visits</Link>
          <ThemePicker />
          <Link className="pill" href="/new" prefetch={false}>New post</Link>
        </div>
      </header>
      <main className="column">
        <h1 className="name">Posts</h1>

        {drafts.length > 0 && (
          <Section title="Drafts">
            <ul className="rows">{drafts.map(renderRow)}</ul>
          </Section>
        )}

        {published.length > 0 && (
          <Section title="Published">
            <ul className="rows">{published.map(renderRow)}</ul>
          </Section>
        )}
      </main>

      <div className="toast" role="status">
        {notice && (
          <p key={notice.key}>
            {notice.text}
            {notice.undoId && (
              <button
                type="button"
                className="toast-undo"
                onClick={() => void handleUndo(notice.undoId!)}
                disabled={undoing}
              >
                Undo
              </button>
            )}
          </p>
        )}
      </div>
    </>
  )
}
