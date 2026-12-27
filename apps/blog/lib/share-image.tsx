import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { ReactNode } from 'react'
import { ImageResponse } from 'next/og'
import { blogUrl } from './data'

export const size = { width: 1200, height: 630 }

const font = (file: string) => readFile(join(process.cwd(), 'assets', file))

/** The picture apps show next to a link to the blog. It looks like the light theme, about three times larger. */
export async function shareImage({ top, title, bottom }: { top?: string; title: ReactNode; bottom?: string }) {
  const [regular, medium, italic] = await Promise.all([
    font('HankenGrotesk-Regular.ttf'),
    font('HankenGrotesk-Medium.ttf'),
    font('Literata-Italic.ttf'),
  ])
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px 64px',
          background: '#ffffff',
          color: '#737373',
          fontFamily: 'Hanken Grotesk',
          fontSize: 32,
          lineHeight: 1.4,
        }}
      >
        <div style={{ display: 'flex' }}>{top}</div>
        {title}
        <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '2px solid #e4e4e4', paddingTop: 32 }}>
          <span>{new URL(blogUrl).host}</span>
          <span>{bottom}</span>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Hanken Grotesk', data: regular, weight: 400, style: 'normal' },
        { name: 'Hanken Grotesk', data: medium, weight: 500, style: 'normal' },
        { name: 'Literata', data: italic, weight: 400, style: 'italic' },
      ],
    },
  )
}
