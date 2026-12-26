import { randomUUID } from 'node:crypto'
import { getDb } from '@viegas/core/db'
import { addImage } from '@viegas/core/posts'
import { hasSession } from '../../../lib/session'
import {
  deleteFiles,
  detectImageFormat,
  MAX_IMAGE_BYTES,
  parseImageDimension,
  saveFile,
} from '../../../lib/storage'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function readBytesWithLimit(request: Request, limit: number): Promise<Uint8Array | 'too-large'> {
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > limit) return 'too-large'
  if (!request.body) return new Uint8Array(0)
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > limit) {
        await reader.cancel()
        return 'too-large'
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

export async function POST(request: Request) {
  if (!(await hasSession())) return new Response(null, { status: 401 })
  const { searchParams } = new URL(request.url)
  const postId = searchParams.get('post')
  const width = parseImageDimension(searchParams.get('width'))
  const height = parseImageDimension(searchParams.get('height'))
  if ((postId !== null && !UUID.test(postId)) || width === null || height === null) {
    return new Response(null, { status: 400 })
  }
  const bytes = await readBytesWithLimit(request, MAX_IMAGE_BYTES)
  if (bytes === 'too-large') return new Response(null, { status: 413 })
  if (bytes.byteLength === 0) return new Response(null, { status: 400 })
  const format = detectImageFormat(bytes)
  if (!format) return new Response(null, { status: 400 })
  const name = `images/${randomUUID()}-${width}x${height}.${format.ext}`
  const url = await saveFile(name, bytes, format.type)
  try {
    await addImage(getDb(), { postId, url, width, height, bytes: bytes.byteLength })
  } catch (error) {
    await deleteFiles([url]).catch(() => {})
    throw error
  }
  return Response.json({ url })
}
