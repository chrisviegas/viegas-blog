import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getDb } from '@viegas/core/db'
import { getPost, listVersions } from '@viegas/core/posts'
import { blogLink } from '../../../lib/blog'
import { requireSession } from '../../../lib/session'
import './editor.css'
import { Editor } from './editor'

export const metadata: Metadata = { title: 'Write' }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export default async function Page({ params }: PageProps<'/write/[id]'>) {
  await requireSession()
  const { id } = await params
  if (!UUID.test(id)) notFound()
  const db = getDb()
  const [post, versions] = await Promise.all([getPost(db, id), listVersions(db, id)])
  return (
    <Editor
      key={id}
      id={id}
      draft={post?.draft ?? ''}
      revision={post?.revision ?? 0}
      published={post?.published ?? null}
      publishedAt={post?.publishedAt ?? null}
      link={post?.published && post.slug ? blogLink(`/${post.slug}`) : null}
      hasVersions={versions.length > 0}
      blog={blogLink('/')}
    />
  )
}
