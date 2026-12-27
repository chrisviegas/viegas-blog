# viegas-blog

A personal blog and its private writing app in one pnpm monorepo. Readers visit a fast static public site backed by Postgres, while one owner writes Markdown posts, uploads images, manages past versions, and reads simple visit reports in a separate password-protected app.

## Folders

- `packages/core`: Shared database schema, Drizzle queries, Markdown renderer, date helpers, and UI components (`@viegas/core`).
- `apps/blog`: Public blog on Next.js with cached pages, an RSS feed at `/rss.xml`, a sitemap at `/sitemap.xml`, a cache refresh endpoint, and lightweight visit tracking.
- `apps/manage`: Private management app for writing drafts, uploading images, restoring versions, publishing posts, adding projects, and viewing visits.

## Run locally

You need Node.js 22 or newer, pnpm 12.30.1, and Docker.

1. Install dependencies:

   ```sh
   pnpm install
   ```

2. Create your local environment file:

   ```sh
   cp .env.example .env
   ```

   Open `.env` and fill in `MANAGE_CODE` (at least 8 characters) and `SHARED_SECRET` (any long random text). Leave `BLOB_READ_WRITE_TOKEN` empty so uploaded images are saved locally in `apps/manage/.uploads`.

3. Start the local Postgres 18 container (port 5433):

   ```sh
   pnpm db:up
   ```

4. Run the database migrations:

   ```sh
   pnpm db:migrate
   ```

5. Optional: load sample posts and projects into an empty local database (this script refuses non-local hosts):

   ```sh
   pnpm db:seed
   ```

6. Start both apps in development mode:

   ```sh
   pnpm dev
   ```

   - Public blog: `http://localhost:4321`
   - Management app: `http://localhost:4322`

## Environment variables

| Variable | Used by | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `apps/blog`, `apps/manage`, `packages/core` | Postgres connection string. Use Neon's pooled URL on Vercel. Migrations connect directly by leaving out `-pooler`. |
| `MANAGE_CODE` | `apps/manage` | Access code to sign in to the management app. Must be at least 8 characters. |
| `SHARED_SECRET` | `apps/blog`, `apps/manage` | Shared secret used to authorize `/api/refresh` and hash daily visitor IDs. Must match in both apps. |
| `BLOG_URL` | `apps/blog`, `apps/manage` | Public blog origin without a trailing slash (defaults to `http://localhost:4321`). |
| `BLOB_READ_WRITE_TOKEN` | `apps/manage` | Vercel Blob token for image uploads. Leave empty locally; required on Vercel (or `BLOB_STORE_ID` with Vercel OIDC). |

## Tests and type checks

Run all unit tests across the three packages:

```sh
pnpm test
```

Run Next.js route type generation and TypeScript checks across the workspace:

```sh
pnpm typecheck
```

## Docs

- [Architecture](docs/architecture.md): how the two apps work together, publishing, access and visits.
- [Database](docs/database.md): the tables, the trash and how to add a migration.
- [Writing](docs/writing.md): supported Markdown, editor keys, images and versions.
- [Deploy](docs/deploy.md): Vercel, Neon, variables, rollback and common problems.
