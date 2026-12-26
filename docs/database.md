# Database

Postgres 18, with the tables defined in [`packages/core/src/schema.ts`](../packages/core/src/schema.ts). Locally it runs in Docker. In production it runs on Neon.

```mermaid
erDiagram
  posts ||--o{ versions : "old texts"
  posts |o--o{ images : "images in the text"
  views ||--o{ actions : "clicks and copies"
  posts {
    uuid id PK
    text slug UK
    text draft
    int revision
    text published
    timestamptz published_at
    timestamptz deleted_at
  }
  versions {
    int id PK
    uuid post_id FK
    text text
    bool was_public
  }
  images {
    int id PK
    uuid post_id FK
    text url
    int width
    int height
    int bytes
  }
  projects {
    uuid id PK
    text name
    text about
    text link
    text repo
    text image
    int position
    timestamptz deleted_at
  }
  views {
    uuid id PK
    text visitor
    text network
    text path
    bool missing
    text referrer
    text country
    text device
    int seconds
    int depth
  }
  actions {
    int id PK
    uuid view_id FK
    text kind
    text target
  }
  login_failures {
    int id PK
    timestamptz at
  }
```

| Table | What it holds |
| --- | --- |
| `posts` | Every post, with its draft and its public text. `published` is null when readers can't see it. |
| `versions` | One text for each publish, plus drafts that were replaced. |
| `images` | The address and size of each uploaded file. `post_id` is null for a project image. |
| `projects` | The projects on the home page. `link` is the website and `repo` is the code. Smaller `position` values come first. |
| `views` | One row for each page a reader opened. |
| `actions` | What the reader clicked or copied on that page. |
| `login_failures` | Tries of the access code that failed. |

## Trash

Deleting a post or a project sets `deleted_at`. After 30 days in the trash it is deleted for good, along with images that nothing uses anymore. The management app does this cleanup, there is no scheduled job.

## Change the tables

1. Edit `packages/core/src/schema.ts`.
2. Write the migration:

   ```sh
   pnpm --filter @viegas/core generate --name what_changed
   ```

3. Read the SQL file it adds to `packages/core/migrations`.
4. Apply it to the local database:

   ```sh
   pnpm db:migrate
   ```

5. Run `pnpm test`. The tests build an in-memory database from the same migrations.

Apply it to production before you push the code that needs it. [deploy.md](deploy.md) has the command.
