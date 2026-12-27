import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { loadPaint } from '@viegas/core/code'
import { summaryOf, titleOf } from '@viegas/core/markdown'
import { Article, PostList, Section } from '@viegas/core/ui'
import { NAME, readPost, readPosts } from '../../lib/data'
import { postData, StructuredData } from '../../lib/structured-data'
import { Contact } from '../contact'

export const dynamic = 'force-static'
export const revalidate = 3600

/** No post is made at build time. Each one is made on its first visit and then reused. */
export const generateStaticParams = () => []

async function find({ params }: PageProps<'/[slug]'>) {
  const { slug } = await params
  const post = await readPost(slug)
  return post ? { slug, ...post } : notFound()
}

export async function generateMetadata(props: PageProps<'/[slug]'>): Promise<Metadata> {
  const { slug, text, date } = await find(props)
  const title = titleOf(text)
  const description = summaryOf(text) || undefined
  const url = `/${slug}`
  return {
    title,
    description,
    alternates: { canonical: url, types: { 'application/rss+xml': '/rss.xml' } },
    openGraph: { type: 'article', title, description, url, publishedTime: date.toISOString() },
  }
}

export default async function Page(props: PageProps<'/[slug]'>) {
  const [{ slug, text, date }, posts] = await Promise.all([find(props), readPosts()])
  const paint = await loadPaint(text)
  const others = posts.filter((post) => post.slug !== slug)
  return (
    <main className="column">
      <StructuredData data={postData({ slug, title: titleOf(text), date })} />
      <a className="home-link" href="/">{NAME}</a>
      <Article text={text} date={date} paint={paint} />
      {others.length > 0 && (
        <div className="more">
          <Section title="More writing">
            <PostList posts={others.slice(0, 3)} />
            {others.length > 3 && <p className="all"><a href="/">All writing</a></p>}
          </Section>
        </div>
      )}
      <Contact />
    </main>
  )
}
