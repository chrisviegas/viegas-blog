import { blogUrl, GITHUB, LINKEDIN, NAME, X } from './data'

const person = { '@type': 'Person', name: NAME, url: blogUrl, sameAs: [GITHUB, X, LINKEDIN] }

/** Tells search engines that the home page is the blog of this person. */
export const siteData = () => ({ '@type': 'WebSite', name: NAME, url: blogUrl, author: person })

/** Tells search engines who wrote a post and when. */
export function postData({ slug, title, date }: { slug: string; title: string; date: Date }) {
  const url = `${blogUrl}/${slug}`
  return {
    '@type': 'BlogPosting',
    headline: title,
    datePublished: date.toISOString(),
    url,
    mainEntityOfPage: url,
    image: `${url}/opengraph-image`,
    author: person,
  }
}

/** Facts about a page for search engines, invisible to readers. `<` is escaped so a title can't close the tag. */
export function StructuredData({ data }: { data: object }) {
  const json = JSON.stringify({ '@context': 'https://schema.org', ...data }).replaceAll('<', '\\u003c')
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />
}
