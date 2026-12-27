import { Section } from '@viegas/core/ui'
import { GITHUB, LINKEDIN, X } from '../lib/data'

/** How to reach me, at the end of the home page and of each post. */
export function Contact() {
  return (
    <Section title="Say hi">
      <p>
        Find me on <a href={GITHUB}>GitHub</a>, <a href={X}>X (twitter)</a> or <a href={LINKEDIN}>LinkedIn</a>.
        There&apos;s also <a href="/rss.xml">RSS</a>.
      </p>
    </Section>
  )
}
