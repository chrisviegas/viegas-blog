import { Section } from '@viegas/core/ui'
import { GITHUB } from '../lib/data'

/** How to reach me, at the end of the home page and of each post. */
export function Contact() {
  return (
    <Section title="Say hi">
      <p>Find me on <a href={GITHUB}>GitHub</a>. There&apos;s also <a href="/rss.xml">RSS</a>.</p>
    </Section>
  )
}
