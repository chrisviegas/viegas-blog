/** The public address of the blog, without a slash at the end. */
export const blogUrl = (process.env.BLOG_URL ?? 'http://localhost:4321').replace(/\/$/, '')

/** Link to a page on the blog marked so the owner's visits are not counted. */
export function blogLink(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${blogUrl}${normalized}?owner`
}

/** Tells the public blog to revalidate its cached pages. Never throws. */
export async function refreshBlog(): Promise<boolean> {
  const secret = process.env.SHARED_SECRET
  if (!secret) return false
  try {
    const response = await fetch(`${blogUrl}/api/refresh`, {
      method: 'POST',
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(5_000),
      cache: 'no-store',
    })
    return response.ok
  } catch {
    return false
  }
}
