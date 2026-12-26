export type Known = {
  draft: string
  revision: number
  published: string | null
  publishedAt: Date | null
  link: string | null
  hasVersions: boolean
}

const posts = new Map<string, Known>()

/** What this tab last saved for a post, when the page is older. The Back button can open an editor with old props. */
export function newest<Props extends Known>(id: string, props: Props): Props {
  const last = posts.get(id)
  return last && last.revision >= props.revision ? { ...props, ...last } : props
}

export function remember(id: string, props: Known, change: Partial<Known>): void {
  const { draft, revision, published, publishedAt, link, hasVersions } = newest(id, props)
  posts.set(id, { draft, revision, published, publishedAt, link, hasVersions, ...change })
}

/** For changes made outside the editor, such as taking a post off the blog. */
export function forget(id: string): void {
  posts.delete(id)
}
