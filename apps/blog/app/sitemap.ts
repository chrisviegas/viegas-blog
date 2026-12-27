import type { MetadataRoute } from 'next'
import { getDb } from '@viegas/core/db'
import { listAddresses } from '@viegas/core/posts'
import { blogUrl } from '../lib/data'

export const dynamic = 'force-static'
export const revalidate = 3600

/** Every page search engines should know. The home page has no date, because nothing records when its projects change. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = await listAddresses(getDb())
  return [{ url: blogUrl }, ...posts.map(({ slug, changed }) => ({ url: `${blogUrl}/${slug}`, lastModified: changed }))]
}
