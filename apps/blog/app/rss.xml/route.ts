import { renderPost } from '@viegas/core/markdown'
import { blogUrl, NAME, readPost, readPosts } from '../../lib/data'

export const dynamic = 'force-static'
export const revalidate = 3600

const escape = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

export async function GET() {
  const posts = await readPosts()
  const items = await Promise.all(
    posts.slice(0, 20).map(async (post) => {
      const url = `${blogUrl}/${post.slug}`
      const html = renderPost((await readPost(post.slug))?.text ?? '').html.replace(/(href|src)="\//g, `$1="${blogUrl}/`)
      return `<item><title>${escape(post.title)}</title><link>${url}</link><guid>${url}</guid><pubDate>${post.date.toUTCString()}</pubDate><description>${escape(html)}</description></item>`
    }),
  )
  const about = `<title>${escape(NAME)}</title><link>${blogUrl}</link><description>${escape(`Posts by ${NAME}`)}</description><language>en</language><atom:link href="${blogUrl}/rss.xml" rel="self" type="application/rss+xml"/>`
  const feed = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>${about}${items.join('')}</channel></rss>\n`
  return new Response(feed, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } })
}
