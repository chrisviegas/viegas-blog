'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { getDb } from '@viegas/core/db'
import {
  moveProjectUp,
  ProjectError,
  removeProject,
  restoreProject,
  saveProject as save,
  type Project,
} from '@viegas/core/projects'
import { refreshBlog } from '../../lib/blog'
import { requireSession } from '../../lib/session'
import { cleanUp } from '../../lib/trash'

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

async function check(id: unknown): Promise<string> {
  await requireSession()
  if (typeof id !== 'string' || !UUID.test(id)) throw new Error('Invalid project.')
  return id
}

/** Goes back to the list after a change, which readers see right away unless the blog did not answer. */
async function finish(query = ''): Promise<never> {
  revalidatePath('/projects', 'layout')
  const refreshed = await refreshBlog()
  const params = new URLSearchParams(query)
  if (!refreshed) params.set('late', '1')
  redirect(params.size ? `/projects?${params}` : '/projects')
}

export async function saveProject(given: Project): Promise<{ error: string }> {
  await check(given.id)
  const { id, name, about, link, repo, image } = given
  if (typeof name !== 'string' || typeof about !== 'string') throw new Error('Invalid project.')
  if ([link, repo, image].some((value) => value !== null && typeof value !== 'string')) throw new Error('Invalid project.')
  try {
    await save(getDb(), { id, name, about, link, repo, image })
  } catch (error) {
    if (error instanceof ProjectError) return { error: error.message }
    throw error
  }
  return finish()
}

export async function moveUp(id: string): Promise<void> {
  await moveProjectUp(getDb(), await check(id))
  await finish()
}

export async function deleteProject(id: string): Promise<void> {
  await removeProject(getDb(), await check(id))
  after(cleanUp)
  await finish(`deleted=${id}`)
}

export async function undoDelete(id: string): Promise<void> {
  await restoreProject(getDb(), await check(id))
  await finish()
}
