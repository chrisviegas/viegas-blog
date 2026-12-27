import { BIO, NAME } from '../lib/data'
import { shareImage } from '../lib/share-image'

export { size } from '../lib/share-image'
export const contentType = 'image/png'
export const alt = `${NAME}. ${BIO}`

export default function Image() {
  return shareImage({
    title: (
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ color: '#1a1a1a', fontSize: 88, fontWeight: 500, lineHeight: 1.15, letterSpacing: '-0.015em' }}>{NAME}</div>
        <div style={{ marginTop: 20, fontFamily: 'Literata', fontStyle: 'italic', fontSize: 44 }}>{BIO}</div>
      </div>
    ),
  })
}
