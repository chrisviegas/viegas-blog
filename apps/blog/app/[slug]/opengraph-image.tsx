import { notFound } from 'next/navigation'
import { dayOf } from '@viegas/core/dates'
import { readingMinutes, renderPost } from '@viegas/core/markdown'
import { NAME, readPost } from '../../lib/data'
import { shareImage } from '../../lib/share-image'

export { size } from '../../lib/share-image'
export const contentType = 'image/png'
export const alt = `The title of a post by ${NAME}`

export const dynamic = 'force-static'
export const revalidate = 3600

/** Like the posts, each image is made on its first visit and then reused. */
export const generateStaticParams = () => []

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const post = await readPost((await params).slug)
  if (!post) notFound()
  const { title, html } = renderPost(post.text)
  const isLong = title.length > 60
  return shareImage({
    top: NAME,
    title: (
      <div
        style={{
          display: 'block',
          color: '#1a1a1a',
          fontSize: isLong ? 64 : 84,
          fontWeight: 500,
          lineHeight: 1.15,
          letterSpacing: '-0.015em',
          textWrap: isLong ? 'wrap' : 'balance',
          wordBreak: 'break-word',
          lineClamp: 4,
        }}
      >
        {title}
      </div>
    ),
    bottom: `${dayOf(post.date)} · ${readingMinutes(html)} min read`,
  })
}
