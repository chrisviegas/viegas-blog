import { createHash, timingSafeEqual } from 'node:crypto'
import { revalidatePath } from 'next/cache'

const digest = (text: string) => createHash('sha256').update(text).digest()

/** Called by the management app after a publish. The next visit to any page reads the database again. */
export async function POST(request: Request) {
  const secret = process.env.SHARED_SECRET
  const given = request.headers.get('authorization') ?? ''
  if (!secret || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) return new Response(null, { status: 401 })
  revalidatePath('/', 'layout')
  return new Response(null, { status: 204 })
}
