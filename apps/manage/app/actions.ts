'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { getDb } from '@viegas/core/db'
import {
  publish,
  PublishError,
  remove,
  restore,
  restoreVersion as restorePostVersion,
  unpublish,
} from '@viegas/core/posts'
import { refreshBlog } from '../lib/blog'
import type { Published } from '../lib/results'
import { requireSession } from '../lib/session'
import { cleanUp } from '../lib/trash'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_TEXT_LENGTH = 1_000_000

const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value)

export async function publishPost(id: string, text: string, base: number): Promise<Published> {
  await requireSession()
  if (!isUuid(id)) return { error: 'Invalid post.' }
  if (!Number.isInteger(base)) return { error: 'Reload the page and try again.' }
  if (typeof text !== 'string' || text.length > MAX_TEXT_LENGTH) return { error: 'This post is too long.' }
  try {
    const { date, ...published } = await publish(getDb(), id, text, base)
    revalidatePath('/', 'layout')
    const refreshed = await refreshBlog()
    return { ...published, date: date.toISOString(), refreshed }
  } catch (error) {
    if (error instanceof PublishError) return { error: error.message }
    throw error
  }
}

export async function unpublishPost(id: string): Promise<{ refreshed: boolean }> {
  await requireSession()
  if (!isUuid(id)) throw new Error('Invalid post.')
  await unpublish(getDb(), id)
  revalidatePath('/', 'layout')
  const refreshed = await refreshBlog()
  return { refreshed }
}

export async function deletePost(id: string): Promise<{ refreshed: boolean }> {
  await requireSession()
  if (!isUuid(id)) throw new Error('Invalid post.')
  await remove(getDb(), id)
  revalidatePath('/', 'layout')
  const refreshed = await refreshBlog()
  after(cleanUp)
  return { refreshed }
}

export async function undoDelete(id: string): Promise<{ refreshed: boolean }> {
  await requireSession()
  if (!isUuid(id)) throw new Error('Invalid post.')
  await restore(getDb(), id)
  revalidatePath('/', 'layout')
  const refreshed = await refreshBlog()
  return { refreshed }
}

export async function restoreVersion(id: string, versionId: number): Promise<void> {
  await requireSession()
  if (!isUuid(id) || typeof versionId !== 'number' || !Number.isInteger(versionId) || versionId < 1) {
    throw new Error('Invalid version.')
  }
  const restored = await restorePostVersion(getDb(), id, versionId)
  if (restored) revalidatePath('/', 'layout')
  redirect(`/write/${id}`)
}
