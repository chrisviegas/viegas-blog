import { getDb } from '@viegas/core/db'
import { emptyTrash } from '@viegas/core/posts'
import { deleteFiles } from './storage'

/** Empties the trash and deletes the files nothing uses anymore. Never throws. */
export async function cleanUp(): Promise<void> {
  try {
    await deleteFiles(await emptyTrash(getDb()))
  } catch (error) {
    console.error('Could not empty the trash', error)
  }
}
