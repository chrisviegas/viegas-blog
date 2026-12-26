import type { ReactNode } from 'react'
import { formatDate } from './dates.ts'
import { Diagrams } from './diagrams.tsx'
import { readingMinutes, renderPost, type Paint } from './markdown.ts'
import type { Listed } from './posts.ts'

/** A block with a small gray label on top. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="section">
      <h2 className="label">{title}</h2>
      {children}
    </section>
  )
}

/** The list of posts with a line between them. */
export function PostList({ posts }: { posts: Listed[] }) {
  return (
    <ul className="rows">
      {posts.map((post) => (
        <li key={post.slug} className="row post-item">
          <a className="row-link" href={`/${post.slug}`}>
            <span className="row-title">{post.title}</span>
            {post.summary && <span className="row-summary">{post.summary}</span>}
          </a>
          <p className="row-date">
            <time dateTime={post.date.toISOString()}>{formatDate(post.date)}</time>
            <span>{post.minutes} min read</span>
          </p>
        </li>
      ))}
    </ul>
  )
}

/** A post with its title, date and reading time. `paint`, from `loadPaint`, colors its code. */
export function Article({ text, date, paint }: { text: string; date: Date; paint?: Paint }) {
  const { title, html } = renderPost(text, paint)
  const hasDiagrams = html.includes('<pre class="diagram">')
  return (
    <article>
      <h1 className="title">{title}</h1>
      <p className="date">
        <time dateTime={date.toISOString()}>{formatDate(date)}</time> · {readingMinutes(html)} min read
      </p>
      {hasDiagrams ? (
        <Diagrams html={html} />
      ) : (
        <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
      )}
    </article>
  )
}
