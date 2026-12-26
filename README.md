# viegas-blog

A personal blog and its private writing app in one pnpm monorepo. Readers visit a fast static public site backed by Postgres, while one owner writes Markdown posts, uploads images, manages past versions, and reads simple visit reports in a separate password-protected app.

## Folders

- `packages/core`: Shared database schema, Drizzle queries, Markdown renderer, date helpers, and UI components (`@viegas/core`).
- `apps/blog`: Public blog on Next.js with cached pages, an RSS feed at `/rss.xml`, a cache refresh endpoint, and lightweight visit tracking.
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

## How publishing works

Every post keeps a `draft` column and a `published` column in Postgres. While you write in `apps/manage`, changes are autosaved to `draft` only, so readers never see unfinished work. When you click Publish or Update, the app writes the text to `published`, saves a copy in `versions`, and sends a signed `POST /api/refresh` request to `apps/blog`. The blog calls `revalidatePath('/', 'layout')` so the next request regenerates the cached home page, post pages, and RSS feed from Postgres. Each draft has a revision number. When two screens edit the same post, the text that gets replaced goes to `versions`, so nothing is lost. If the refresh call fails, cached pages still refresh automatically after one hour.

The words of the home page are in `apps/blog/app/page.tsx` and `apps/blog/app/contact.tsx`. Its projects are in the `projects` table and are added, changed and ordered on the Projects screen of the management app. Saving a project puts it on the blog right away.

Both apps follow the light or dark setting of the device. Someone who picks a theme keeps it in their browser.

## Markdown support

Posts start with a `# Title` line and support GitHub Flavored Markdown: headings (`h2`–`h4` with automatic anchor IDs), paragraphs, lists, task lists, tables with column alignment, blockquotes, links, reference links, horizontal rules, inline code, and syntax-highlighted fenced code blocks (rendered on the server with Shiki).

Posts also support footnotes (`[^1]` and `[^1]: ...`), quiet callouts (`> [!NOTE]`, `TIP`, `IMPORTANT`, `WARNING`, `CAUTION`), image captions (`![alt](url "caption")` alone in a paragraph), safe inline HTML (`<details>`, `<summary>`, `<kbd>`, `<mark>`, `<sub>`, `<sup>`, `<del>`, `<abbr>`, `<dl>`, sized `<img>`, tables), and Mermaid diagrams in ```` ```mermaid ```` blocks.

## Deploy on Vercel

Deploy the repository as two Vercel projects backed by one Neon Postgres database and one Vercel Blob store.

1. Create a Neon Postgres database and copy its pooled connection string.
2. Run the migrations against Neon before the first build, because the build reads the database. Do the same before each deploy that adds a migration:

   ```sh
   DATABASE_URL="postgres://..." pnpm db:migrate
   ```

3. In Vercel, create the first project from this repository and set its Root Directory to `apps/blog`.
4. Add these environment variables to the `apps/blog` project: `DATABASE_URL` (Neon pooled URL), `SHARED_SECRET`, and `BLOG_URL` (the public blog URL, with no trailing slash).
5. Deploy `apps/blog`. The build reads the migrated database to prerender the home page, posts, and RSS feed.
6. In Vercel, create a second project from the same repository and set its Root Directory to `apps/manage`.
7. Attach a Vercel Blob store to the `apps/manage` project (this sets `BLOB_READ_WRITE_TOKEN`).
8. Add the remaining environment variables to `apps/manage`: `DATABASE_URL` (same Neon pooled URL), `MANAGE_CODE` (at least 8 characters), `SHARED_SECRET` (exact same value as in `apps/blog`), and `BLOG_URL` (same public blog URL).
9. Deploy `apps/manage`. Open it, enter `MANAGE_CODE`, and publish from there.
