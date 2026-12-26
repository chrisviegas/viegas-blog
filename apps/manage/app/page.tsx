import type { Metadata } from 'next'
import { formatDate, formatRecent } from '@viegas/core/dates'
import { getDb } from '@viegas/core/db'
import { listAll } from '@viegas/core/posts'
import { countViews } from '@viegas/core/visits'
import { blogLink } from '../lib/blog'
import { requireSession } from '../lib/session'
import { Posts, type PostRow } from './posts'

export const metadata: Metadata = { title: 'Posts' }

export default async function Page() {
  await requireSession()
  const db = getDb()
  const [all, views] = await Promise.all([listAll(db), countViews(db)])

  const drafts: PostRow[] = []
  const published: PostRow[] = []

  for (const post of all) {
    const isDraft = post.state === 'draft'
    const row: PostRow = {
      id: post.id,
      title: post.title || 'Untitled',
      summary: post.summary,
      state: post.state,
      dateLabel: isDraft ? formatRecent(post.date) : formatDate(post.date),
      isoDate: post.date.toISOString(),
      views: post.slug ? (views.get(`/${post.slug}`) ?? 0) : 0,
      blogHref: !isDraft && post.slug ? blogLink(`/${post.slug}`) : null,
    }
    if (isDraft) drafts.push(row)
    else published.push(row)
  }

  return <Posts drafts={drafts} published={published} />
}
