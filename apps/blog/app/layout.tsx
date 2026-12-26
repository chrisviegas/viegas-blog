import type { Metadata, Viewport } from 'next'
import { RESTORE_THEME } from '@viegas/core/theme'
import { ThemePicker } from '@viegas/core/theme-picker'
import { blogUrl, NAME } from '../lib/data'
import { fonts } from '../lib/fonts'
import './globals.css'
import { Tracker } from './tracker'

export const viewport: Viewport = {
  viewportFit: 'cover',
  colorScheme: 'light dark',
}

export const metadata: Metadata = {
  metadataBase: new URL(blogUrl),
  title: { default: NAME, template: `%s · ${NAME}` },
  alternates: { types: { 'application/rss+xml': '/rss.xml' } },
}

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={fonts} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: RESTORE_THEME }} />
        <div className="corner"><ThemePicker /></div>
        {children}
        <Tracker />
      </body>
    </html>
  )
}
