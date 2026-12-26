import type { Metadata } from 'next'
import { randomUUID } from 'node:crypto'
import { notFound } from 'next/navigation'
import { getDb } from '@viegas/core/db'
import { getProject } from '@viegas/core/projects'
import { requireSession } from '../../../lib/session'
import { ProjectForm } from './form'

export const metadata: Metadata = { title: 'Project' }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export default async function Page({ params }: PageProps<'/projects/[id]'>) {
  await requireSession()
  const { id } = await params
  if (id === 'new') {
    return <ProjectForm isNew project={{ id: randomUUID(), name: '', about: '', link: null, repo: null, image: null }} />
  }
  const project = UUID.test(id) ? await getProject(getDb(), id) : null
  if (!project || project.deleted) notFound()
  const { name, about, link, repo, image } = project
  return <ProjectForm key={id} project={{ id, name, about, link, repo, image }} />
}
