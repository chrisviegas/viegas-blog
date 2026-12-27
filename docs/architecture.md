# Architecture

The repository holds two Next.js apps and one shared package. Readers use the blog. The owner writes in the management app. Both read the same Postgres database, and they never import code from each other.

```mermaid
flowchart LR
  reader([Reader]) --> blog[apps/blog]
  owner([Owner]) --> manage[apps/manage]
  blog --> db[(Postgres)]
  manage --> db
  manage -- uploads --> blob[(Vercel Blob)]
  reader -- images --> blob
  manage -- refresh --> blog
```

| Part | What it does |
| --- | --- |
| `apps/blog` | Home page, posts, RSS feed, sitemap and the script that records visits. |
| `apps/manage` | Post list, editor, versions, projects and visits, behind one access code. |
| `packages/core` | Database tables and queries, Markdown to HTML, and the styles both apps share. |

Both apps turn Markdown into HTML with the same code in `packages/core/src/markdown.ts`, so the preview matches the published post.

## Publishing

A post has two texts. `draft` is what the owner is writing, and `published` is what readers see. Saving changes only the draft.

```mermaid
sequenceDiagram
  actor Owner
  participant Manage as apps/manage
  participant DB as Postgres
  participant Blog as apps/blog
  Owner->>Manage: Publish
  Manage->>DB: copy the draft to published, keep a version
  Manage->>Blog: POST /api/refresh with SHARED_SECRET
  Blog->>Blog: mark every page as old
  Note over Blog: The next visit builds the page again
```

If the refresh call fails, the post is still published. Blog pages expire after one hour, so readers get the new text then.

The first publish picks the address from the title. The address never changes after that, even if the title does.

## Pages and caching

Every blog page is static with `revalidate = 3600`. Home and the feed are built during the deploy. Each post page is built on its first visit. Most visits read a stored page and never reach the database.

The build reads the database, so migrations have to run before a deploy. See [deploy.md](deploy.md).

Code is colored on the server with Shiki. Mermaid is downloaded by the reader's browser, and only on posts that have a diagram.

## Two screens on the same post

Each draft has a `revision` number that goes up on every change. The editor sends the number it started from. If the numbers don't match, another screen saved first. The new text is stored in the draft, and the text it replaces goes to `versions`.

## Access

The management app has no users. `MANAGE_CODE` opens it.

- A right code sets a signed cookie that lasts 30 days. The code signs the cookie, so changing the code signs every browser out.
- Each try is written to the database before it is checked. After 10 wrong tries in one minute, the app refuses every code until the minute passes.

## Visits

A small script on each blog page reports the page, the site the reader came from, the time on the page, how far they scrolled, and what they clicked or copied.

- It sets no cookies.
- The IP address is never stored. The blog mixes it with the browser name, the date and `SHARED_SECRET` into a code. The code changes every day, so a reader can't be followed from one day to the next.
- Bots are ignored.
- One connection can record at most 600 page views in an hour.
- "View" links in the management app end in `?owner`. The browser that opens one is remembered, and its visits are not counted.

## Themes

Both apps follow the light or dark setting of the device. A reader who picks a theme keeps it in that browser's `localStorage`.

## Choices

| Choice | Why |
| --- | --- |
| Posts in Postgres, not in files | Vercel functions can't keep files. |
| Two apps, not one | The public site has no code that can change a post. |
| One access code, no accounts | There is one writer. |
| Home page text in the code | It rarely changes. Only the projects have a screen. |
