'use client'

import Link from 'next/link'
import { useRef, useState, useTransition, type FormEvent } from 'react'
import { MAX_ABOUT, MAX_NAME } from '@viegas/core/limits'
import type { Project } from '@viegas/core/projects'
import { ImageError, uploadImage } from '../../../lib/image'
import { deleteProject, saveProject } from '../actions'
import '../projects.css'

const FAILED = "That didn't work. Try again."

/** Rethrows what Next.js throws to change the page. Anything else is a real failure. */
const isRedirect = (error: unknown) => error instanceof Error && 'digest' in error && String(error.digest).startsWith('NEXT_REDIRECT')

export function ProjectForm({ project, isNew = false }: { project: Project; isNew?: boolean }) {
  const [given] = useState(project)
  const [image, setImage] = useState(given.image)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const picker = useRef<HTMLInputElement>(null)

  const addImage = async (file: File | undefined) => {
    if (!file || uploading) return
    setError('')
    setUploading(true)
    try {
      setImage(await uploadImage(null, file))
    } catch (problem) {
      setError(problem instanceof ImageError ? problem.message : "The image wasn't added.")
    } finally {
      setUploading(false)
    }
  }

  const run = (work: () => Promise<{ error: string } | void>) => {
    setError('')
    start(async () => {
      try {
        const result = await work()
        if (result) setError(result.error)
      } catch (problem) {
        if (isRedirect(problem)) throw problem
        setError(FAILED)
      }
    })
  }

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending || uploading) return
    const data = new FormData(event.currentTarget)
    const field = (name: string) => String(data.get(name) ?? '')
    run(() => saveProject({ id: given.id, name: field('name'), about: field('about'), link: field('link'), image }))
  }

  return (
    <form
      className="project-form"
      onSubmit={save}
      onPaste={(event) => {
        const [file] = event.clipboardData.files
        if (!file) return
        event.preventDefault()
        void addImage(file)
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        const [file] = event.dataTransfer.files
        if (!file) return
        event.preventDefault()
        void addImage(file)
      }}
    >
      <header className="bar">
        <Link href="/projects">Projects</Link>
        <div className="bar-end">
          {!isNew && (
            <button type="button" disabled={pending} onClick={() => run(() => deleteProject(given.id))}>Delete</button>
          )}
          <button type="submit" className="pill" disabled={pending || uploading}>{isNew ? 'Add' : 'Save'}</button>
        </div>
      </header>
      <main className="column">
        <h1 className="name">{isNew ? 'New project' : given.name}</h1>
        <label className="field">
          <span className="label">Name</span>
          <input name="name" defaultValue={given.name} maxLength={MAX_NAME} autoFocus={isNew} autoComplete="off" required />
        </label>
        <label className="field">
          <span className="label">What it is</span>
          <input name="about" defaultValue={given.about} maxLength={MAX_ABOUT} autoComplete="off" />
        </label>
        <label className="field">
          <span className="label">Link (optional)</span>
          <input name="link" defaultValue={given.link ?? ''} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" />
        </label>
        <div className="field">
          <span className="label">Image (optional)</span>
          {image && <img src={image} alt="" />}
          <div className="field-actions">
            <button type="button" disabled={uploading} onClick={() => picker.current?.click()}>
              {uploading ? 'Adding…' : image ? 'Change' : 'Choose an image'}
            </button>
            {!image && !uploading && <span className="hint">or paste it, or drop it here</span>}
            {image && !uploading && <button type="button" onClick={() => setImage(null)}>Remove</button>}
          </div>
          <input
            ref={picker}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              void addImage(event.target.files?.[0])
              event.target.value = ''
            }}
          />
        </div>
      </main>
      <div className="toast" role="alert">{error && <p key={error}>{error}</p>}</div>
    </form>
  )
}
