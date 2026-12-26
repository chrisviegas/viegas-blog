import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { safeNextPath } from '../../lib/auth'
import { hasSession } from '../../lib/session'
import { EnterForm } from './form'

export const metadata: Metadata = { title: 'Enter' }

export default async function Page({ searchParams }: PageProps<'/enter'>) {
  const { next } = await searchParams
  const target = safeNextPath(typeof next === 'string' ? next : undefined)
  if (await hasSession()) redirect(target)
  return (
    <main className="column">
      <EnterForm next={target} />
    </main>
  )
}
