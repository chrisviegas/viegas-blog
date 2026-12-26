import { randomUUID } from 'node:crypto'

/** The writing screen of a post that does not exist yet. Its first save creates it. */
export const newPostPath = () => `/write/${randomUUID()}`
