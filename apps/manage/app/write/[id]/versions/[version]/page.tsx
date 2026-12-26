import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { loadPaint } from '@viegas/core/code'
import { getDb } from '@viegas/core/db'
import { getPost, getVersion } from '@viegas/core/posts'
import { Article } from '@viegas/core/ui'
import { requireSession } from '../../../../../lib/session'
import { restoreVersion } from '../../../../actions'
import '../versions.css'
import { RestoreButton } from './restore'

export const metadata: Metadata = { title: 'Version' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const INT = /^[1-9]\d{0,9}$/
const MAX_INT = 2_147_483_647

export default async function Page({ params }: PageProps<'/write/[id]/versions/[version]'>) {
  await requireSession()
  const { id, version } = await params
  const versionId = Number(version)
  if (!UUID.test(id) || !INT.test(version) || versionId > MAX_INT) notFound()

  const db = getDb()
  const [post, entry] = await Promise.all([getPost(db, id), getVersion(db, id, versionId)])
  if (!post || !entry) notFound()

  const paint = await loadPaint(entry.text)
  const restore = restoreVersion.bind(null, id, entry.id)

  return (
    <>
      <header className="bar">
        <Link href={`/write/${id}/versions`}>Versions</Link>
        <div className="bar-end">
          <form action={restore}>
            <RestoreButton />
          </form>
        </div>
      </header>
      <main className="column">
        <p className="label version-note">
          Restoring puts this text in the editor. Readers see it only after you publish.
        </p>
        <Article text={entry.text} date={post.publishedAt ?? entry.createdAt} paint={paint} />
      </main>
    </>
  )
}
