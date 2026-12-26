import type { Metadata } from 'next'
import Link from 'next/link'
import { formatMoment } from '@viegas/core/dates'
import { getDb } from '@viegas/core/db'
import { listPublished } from '@viegas/core/posts'
import { ThemePicker } from '@viegas/core/theme-picker'
import { Section } from '@viegas/core/ui'
import { reportVisits } from '@viegas/core/visits'
import { requireSession } from '../../lib/session'
import { formatHeadline, formatTrace, pageName, pageSummary, plural } from '../../lib/trace'
import './visits.css'

export const metadata: Metadata = { title: 'Visits' }

export default async function Page() {
  await requireSession()
  const db = getDb()
  const [report, posts] = await Promise.all([reportVisits(db), listPublished(db)])
  const titles = new Map(posts.map((post) => [`/${post.slug}`, post.title]))
  const hasVisits = report.views > 0 || report.missing.length > 0 || report.traces.length > 0
  const traces = report.traces.map((trace) => formatTrace(trace, titles))

  return (
    <>
      <header className="bar">
        <Link href="/">Posts</Link>
        <div className="bar-end"><ThemePicker /></div>
      </header>
      <main className="column">
        <h1 className="name">Visits</h1>
        {!hasVisits ? (
          <p className="intro">No visits yet. They show up here as soon as someone opens the blog.</p>
        ) : (
          <>
            <p className="intro">{formatHeadline(report.views, report.readers)}</p>
            <p className="visits-note">
              A reader is one browser on one day. Your own visits are left out once you open the blog from here.
            </p>

            {report.pages.length > 0 && (
              <Section title="Pages">
                <ul className="rows">
                  {report.pages.map((page) => (
                    <li key={page.path} className="row visit-row">
                      <div className="visit-head">
                        <span className="row-title">{pageName(page.path, titles)}</span>
                        <span className="row-date">{plural(page.views, 'view')}</span>
                      </div>
                      <span className="row-summary">{pageSummary(page)}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {report.referrers.length > 0 && (
              <Section title="Where they came from">
                <ul className="rows">
                  {report.referrers.map((referrer) => (
                    <li key={referrer.site} className="row visit-row">
                      <div className="visit-head">
                        <span className="row-title">{referrer.site}</span>
                        <span className="row-date">{plural(referrer.readers, 'reader')}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {report.missing.length > 0 && (
              <Section title="Links that lead nowhere">
                <ul className="rows">
                  {report.missing.map((item) => (
                    <li key={item.path} className="row visit-row">
                      <div className="visit-head">
                        <span className="row-title">{item.path}</span>
                        <span className="row-date">{plural(item.views, 'view')}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {traces.length > 0 && (
              <Section title="Latest readers">
                <ul className="rows">
                  {traces.map((trace, index) => (
                    <li key={trace.visitor} className="row trace-row">
                      <details open={index === 0}>
                        <summary className="trace-summary">
                          <span className="visit-head">
                            <span className="row-title">{trace.who}</span>
                            <time className="row-date" dateTime={trace.at.toISOString()}>
                              {formatMoment(trace.at)}
                            </time>
                          </span>
                          <span className="row-summary">{trace.summary}</span>
                        </summary>
                        <ol className="trace-steps">
                          {trace.lines.map((line, stepIndex) => (
                            <li key={stepIndex} className="trace-step">
                              <time className="trace-time" dateTime={line.at.toISOString()}>
                                {line.time}
                              </time>
                              <span className="trace-body">
                                <span className={line.detail ? 'trace-text' : undefined}>{line.text}</span>
                                {line.detail && <span className="trace-detail">{line.detail}</span>}
                              </span>
                            </li>
                          ))}
                        </ol>
                      </details>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </>
        )}
      </main>
    </>
  )
}
