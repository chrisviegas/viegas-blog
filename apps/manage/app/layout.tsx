import type { Metadata, Viewport } from 'next'
import { RESTORE_THEME } from '@viegas/core/theme'
import { fonts } from '../lib/fonts'
import './globals.css'

export const viewport: Viewport = {
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  colorScheme: 'light dark',
}

export const metadata: Metadata = {
  title: { default: 'Posts', template: '%s · Manage' },
  robots: { index: false, follow: false },
}

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={fonts} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: RESTORE_THEME }} />
        {children}
      </body>
    </html>
  )
}
