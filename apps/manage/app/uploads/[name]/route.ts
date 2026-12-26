import { readFile } from 'node:fs/promises'
import { detectImageFormat, safeUploadPath } from '../../../lib/storage'

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  if (process.env.VERCEL) return new Response(null, { status: 404 })
  const { name } = await params
  const file = safeUploadPath(name)
  if (!file) return new Response(null, { status: 404 })
  let bytes: Buffer
  try {
    bytes = await readFile(file)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return new Response(null, { status: 404 })
    throw error
  }
  const format = detectImageFormat(bytes)
  if (!format) return new Response(null, { status: 404 })
  return new Response(new Uint8Array(bytes), {
    headers: {
      'content-type': format.type,
      'cache-control': 'public, max-age=31536000, immutable',
    },
  })
}
