import { cache } from 'react'
import { getDb } from '@viegas/core/db'
import { getPublished, listPublished } from '@viegas/core/posts'
import { listProjects } from '@viegas/core/projects'

export const NAME = 'Christian Viegas'
export const BIO = 'AI Engineer doing stuff.'
export const GITHUB = 'https://github.com/chrisviegas'
export const X = 'https://x.com/viegaschriss'
export const LINKEDIN = 'https://www.linkedin.com/in/christianviegas/'

/** Public posts, read once per page. */
export const readPosts = cache(() => listPublished(getDb()))

/** The public text of one post, read once per page. */
export const readPost = cache((slug: string) => getPublished(getDb(), slug))

/** The projects of the home page. */
export const readProjects = () => listProjects(getDb())

/** The public address of the blog, without a slash at the end. */
export const blogUrl = (process.env.BLOG_URL ?? 'http://localhost:4321').replace(/\/$/, '')
