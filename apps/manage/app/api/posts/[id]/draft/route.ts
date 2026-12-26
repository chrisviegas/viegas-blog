import { getDb } from '@viegas/core/db'
import { saveDraft } from '@viegas/core/posts'
import { hasSession } from '../../../../../lib/session'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_CHARS = 1_000_000

async function readTextWithLimit(request: Request, limit: number): Promise<string | null> {
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > limit * 4) return null
  if (!request.body) return ''
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      text += decoder.decode(value, { stream: true })
      if (text.length > limit) {
        await reader.cancel()
        return null
      }
    }
    text += decoder.decode()
    return text.length > limit ? null : text
  } finally {
    reader.releaseLock()
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasSession())) return new Response(null, { status: 401 })
  const { id } = await params
  if (!UUID.test(id)) return new Response(null, { status: 400 })
  const base = Number.parseInt(new URL(request.url).searchParams.get('base') ?? '', 10)
  if (Number.isNaN(base)) return new Response(null, { status: 400 })
  const text = await readTextWithLimit(request, MAX_CHARS)
  if (text === null) return new Response(null, { status: 400 })
  const saved = await saveDraft(getDb(), id, text, base)
  return saved ? Response.json(saved) : new Response(null, { status: 410 })
}
