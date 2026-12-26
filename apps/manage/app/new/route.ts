import { redirect } from 'next/navigation'
import { newPostPath } from '../../lib/new-post'
import { hasSession } from '../../lib/session'

export async function GET() {
  redirect((await hasSession()) ? newPostPath() : '/enter?next=/new')
}
