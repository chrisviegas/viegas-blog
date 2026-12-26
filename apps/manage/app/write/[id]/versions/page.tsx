import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { formatMoment } from '@viegas/core/dates'
import { getDb } from '@viegas/core/db'
import { countWords, renderPost, titleOf } from '@viegas/core/markdown'
import { getPost, listVersions } from '@viegas/core/posts'
import { Section } from '@viegas/core/ui'
import { requireSession } from '../../../../lib/session'
import './versions.css'

export const metadata: Metadata = { title: 'Versions' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function Page({ params }: PageProps<'/write/[id]/versions'>) {
  await requireSession()
  const { id } = await params
  if (!UUID.test(id)) notFound()

  const db = getDb()
  const post = await getPost(db, id)
  if (!post) notFound()

  const versions = await listVersions(db, id)
  const postTitle = titleOf(post.draft) || 'Untitled'
  const liveId = post.published === null ? null : (versions.find((entry) => entry.text === post.published)?.id ?? null)

  return (
    <>
      <header className="bar">
        <Link href={`/write/${id}`}>Back</Link>
      </header>
      <main className="column">
        <h1 className="name">{postTitle}</h1>
        <Section title="Versions">
          {versions.length === 0 ? (
            <p className="versions-empty">Nothing published yet. Each time you publish, a copy is kept here.</p>
          ) : (
            <ul className="rows">
              {versions.map((entry) => {
                const { title, html } = renderPost(entry.text)
                const versionTitle = title || 'Untitled'
                const words = countWords(`${title} ${html}`)
                const badge = entry.id === liveId ? 'On the blog' : !entry.wasPublic ? 'Never published' : null
                return (
                  <li key={entry.id} className="row version-row">
                    <Link className="row-link version-main" href={`/write/${id}/versions/${entry.id}`}>
                      <span className="row-title">{formatMoment(entry.createdAt)}</span>
                      <span className="row-summary">
                        {`${versionTitle}, ${words}\u00a0${words === 1 ? 'word' : 'words'}`}
                      </span>
                    </Link>
                    {badge && <span className="row-date version-badge">{badge}</span>}
                  </li>
                )
              })}
            </ul>
          )}
        </Section>
      </main>
    </>
  )
}
