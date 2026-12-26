import type { Metadata } from 'next'
import { MISSING } from '../lib/visit'

export const metadata: Metadata = { title: 'Page not found' }

export default function NotFound() {
  return (
    <main className="column" id={MISSING}>
      <h1 className="name">There's no page here</h1>
      <p className="intro">The link may be wrong, or I took the post down. <a href="/">Go to the home page</a>.</p>
    </main>
  )
}
