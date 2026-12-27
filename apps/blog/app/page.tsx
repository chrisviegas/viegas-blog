import type { Project } from '@viegas/core/projects'
import { PostList, Section } from '@viegas/core/ui'
import { BIO, NAME, readPosts, readProjects } from '../lib/data'
import { siteData, StructuredData } from '../lib/structured-data'
import { Contact } from './contact'

export const dynamic = 'force-static'
export const revalidate = 3600

/** Posts on the page before "See more". */
const FIRST_POSTS = 6

const ProjectItem = ({ name, about, link, repo, image }: Project) => (
  <li>
    {image && <img src={image} alt="" loading="lazy" decoding="async" />}
    <span className="project-name">{link ? <a href={link}>{name}</a> : name}</span>
    {about && <p>{about}</p>}
    {repo && <p className="project-code"><a href={repo} aria-label={`Code of ${name}`}>Code</a></p>}
  </li>
)

export default async function Page() {
  const [posts, projects] = await Promise.all([readPosts(), readProjects()])
  return (
    <main className="column">
      <StructuredData data={siteData()} />
      <h1 className="name">{NAME}</h1>
      <div className="intro words">
        <p><em>{BIO}</em></p>
      </div>

      {posts.length > 0 && (
        <Section title="Writing">
          <PostList posts={posts.slice(0, FIRST_POSTS)} />
          {posts.length > FIRST_POSTS && (
            <details className="more-posts">
              <summary>See more</summary>
              <PostList posts={posts.slice(FIRST_POSTS)} />
            </details>
          )}
        </Section>
      )}

      {projects.length > 0 && (
        <Section title="Projects">
          <ul className="projects">{projects.map((project) => <ProjectItem key={project.id} {...project} />)}</ul>
        </Section>
      )}

      <Contact />
    </main>
  )
}
