# Deploy

The repository runs as two Vercel projects that share one Neon database. Images go to one Vercel Blob store. Functions, database and images are all in São Paulo. The free plans are enough for a personal blog.

| Vercel project | Folder | Address |
| --- | --- | --- |
| `viegas-blog` | `apps/blog` | `viegas.vocalize.com.br` |
| `viegas-manage` | `apps/manage` | `viegas-manage.vercel.app` |

The commands below use the Vercel CLI. Run `npx vercel login` once first.

## Ship a change

1. Run `pnpm test` and `pnpm typecheck`.
2. If the change adds a migration, apply it to production first, because the build reads the database:

   ```sh
   npx vercel env run -e production --project viegas-blog -- sh -c 'DATABASE_URL="$POSTGRES_URL" pnpm db:migrate'
   ```

   `vercel env run` prefers the values in your local `.env`, so a plain `pnpm db:migrate` here would update the database on your computer. `POSTGRES_URL` is the same production address, set by Neon. Keep it out of `.env`.

3. Push to `main`. Vercel builds both projects and puts them online in about a minute. If a build fails, the version that is online stays.

Other branches are not deployed, because the database settings exist only for Production. The rule is in each `vercel.json`.

Publishing a post doesn't need any of this.

## Undo a deploy

List the deploys, copy the address of the previous one and make it live again:

```sh
npx vercel ls viegas-blog --prod
npx vercel rollback <address>
```

This doesn't undo migrations. Write them so the previous version of the code still works, for example by adding a column in one deploy and removing the old one in a later deploy.

## Environment variables

Set them for Production only. A preview deploy with these values would read and write the real database.

| Variable | Blog | Manage | Value |
| --- | --- | --- | --- |
| `DATABASE_URL` | yes | yes | Set by Neon. The pooled address. |
| `SHARED_SECRET` | yes | yes | Long random text, the same in both. |
| `BLOG_URL` | yes | yes | The public address, with no slash at the end. |
| `MANAGE_CODE` | no | yes | The access code. Use a long one, the app is on a public address. |
| `BLOB_READ_WRITE_TOKEN` | no | yes | Set by the Blob store. |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | no | yes | From `openssl rand -base64 32`. Keeps pages that are already open working after a deploy. |

A new value takes effect on the next deploy.

## First setup

1. Create the two projects. Set the root directory of each one to its folder, and include files outside of it, because both use `packages/core`.
2. Create the database and connect it to both projects:

   ```sh
   npx vercel integration add neon --name viegas-blog-db --billing-plan free_v3 --meta region=gru1 --meta auth=false -e production
   ```

3. Create the image store from a folder linked to `viegas-manage`:

   ```sh
   npx vercel blob create-store viegas-images --access public --region gru1 --environment production --yes
   ```

4. Add the other variables from the table above.
5. Run the migrations with the command from "Ship a change".
6. Install the [Vercel app on GitHub](https://github.com/apps/vercel) for this repository, then connect it to both projects:

   ```sh
   npx vercel git connect https://github.com/chrisviegas/viegas-blog.git --project viegas-blog
   npx vercel git connect https://github.com/chrisviegas/viegas-blog.git --project viegas-manage
   ```

7. Add the domain to `viegas-blog`. Vercel shows the DNS records to create. In Cloudflare, set them to "DNS only".
8. Deploy the blog, then the management app.

## When something is wrong

| What happens | Where to look |
| --- | --- |
| The blog build fails with a database error | The migrations didn't run, or `DATABASE_URL` is missing. |
| A post is published but the blog shows the old text | `BLOG_URL` or `SHARED_SECRET` differs between the projects. The page updates within an hour anyway. |
| "This app was updated while the page was open" | An action changed in the deploy. Reload the page. The text is already saved. |
| Images don't upload | The Blob store isn't connected to `viegas-manage`. |
| The right code is refused | More than 10 wrong tries in the last minute. Wait a minute. |
