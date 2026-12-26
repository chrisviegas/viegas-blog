import type { Metadata } from 'next'
import Link from 'next/link'
import { getDb } from '@viegas/core/db'
import { getProject, listProjects } from '@viegas/core/projects'
import { blogLink } from '../../lib/blog'
import { DELAYED } from '../../lib/results'
import { requireSession } from '../../lib/session'
import { moveUp, undoDelete } from './actions'
import './projects.css'

export const metadata: Metadata = { title: 'Projects' }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export default async function Page({ searchParams }: PageProps<'/projects'>) {
  await requireSession()
  const { deleted, late } = await searchParams
  const db = getDb()
  const [projects, gone] = await Promise.all([
    listProjects(db),
    typeof deleted === 'string' && UUID.test(deleted) ? getProject(db, deleted) : null,
  ])
  const undo = gone?.deleted ? gone : null

  return (
    <>
      <header className="bar">
        <Link href="/">Posts</Link>
        <div className="bar-end">
          <a href={blogLink('/')} target="_blank" rel="noopener">View page</a>
          <Link className="pill" href="/projects/new" prefetch={false}>Add project</Link>
        </div>
      </header>
      <main className="column">
        <h1 className="name">Projects</h1>
        {projects.length === 0 ? (
          <p className="intro">No projects yet. Add one and it shows on your home page.</p>
        ) : (
          <ul className="rows project-rows">
            {projects.map((project, index) => (
              <li key={project.id} className="row project-row">
                <Link className="row-link" href={`/projects/${project.id}`}>
                  <span className="row-title">{project.name}</span>
                  {project.about && <span className="row-summary">{project.about}</span>}
                </Link>
                {project.image && <img src={project.image} alt="" />}
                {index > 0 && (
                  <form action={moveUp.bind(null, project.id)}>
                    <button type="submit" aria-label={`Move ${project.name} up`}>Up</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
      <div className="toast" role="status">
        {(undo || late) && (
          <form key={undo?.id} action={undo ? undoDelete.bind(null, undo.id) : undefined}>
            {undo && `Deleted "${undo.name}". `}
            {late && DELAYED}
            {undo && <button type="submit">Undo</button>}
          </form>
        )}
      </div>
    </>
  )
}
