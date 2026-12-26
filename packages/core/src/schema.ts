import { boolean, index, integer, pgTable, serial, text, timestamp, uuid } from 'drizzle-orm/pg-core'

const moment = (name: string) => timestamp(name, { withTimezone: true })

/** Every post. */
export const posts = pgTable('posts', {
  id: uuid().primaryKey(),
  /** Address on the blog. Set by the first publish and never changed after it. */
  slug: text().unique(),
  /** What is being written. */
  draft: text().notNull().default(''),
  /** Goes up by one each time the draft changes. Shows when two screens edit the same post. */
  revision: integer().notNull().default(0),
  /** What readers see. Null when the post is not public. */
  published: text(),
  /** Day of the first publish. Kept when the post is unpublished. */
  publishedAt: moment('published_at'),
  createdAt: moment('created_at').notNull().defaultNow(),
  updatedAt: moment('updated_at').notNull().defaultNow(),
  /** Set when the post is in the trash. */
  deletedAt: moment('deleted_at'),
})

/** Old texts of a post: one for each publish, and any draft that was replaced or thrown away. */
export const versions = pgTable(
  'versions',
  {
    id: serial().primaryKey(),
    postId: uuid('post_id').notNull().references(() => posts.id, { onDelete: 'cascade' }),
    text: text().notNull(),
    /** False for a draft that readers never saw. */
    wasPublic: boolean('was_public').notNull(),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (table) => [index('versions_post_id').on(table.postId)],
)

/** What the home page shows under Projects. */
export const projects = pgTable('projects', {
  id: uuid().primaryKey(),
  name: text().notNull(),
  about: text().notNull().default(''),
  /** The website. The name on the home page links to it. */
  link: text(),
  /** Where the code is. */
  repo: text(),
  /** Address of an image in `images`. */
  image: text(),
  /** Smaller numbers come first. */
  position: integer().notNull(),
  createdAt: moment('created_at').notNull().defaultNow(),
  /** Set when the project is in the trash. */
  deletedAt: moment('deleted_at'),
})

/** Every image file and the post it belongs to, or none for a project. The files live in Vercel Blob. */
export const images = pgTable(
  'images',
  {
    id: serial().primaryKey(),
    postId: uuid('post_id').references(() => posts.id, { onDelete: 'cascade' }),
    url: text().notNull(),
    width: integer().notNull(),
    height: integer().notNull(),
    bytes: integer().notNull(),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (table) => [index('images_post_id').on(table.postId)],
)

/** Wrong tries of the management app code. */
export const loginFailures = pgTable('login_failures', {
  id: serial().primaryKey(),
  at: moment('at').notNull().defaultNow(),
})

/** One page opened by one reader. */
export const views = pgTable(
  'views',
  {
    /** Made in the browser, so later messages about the same page find this row. */
    id: uuid().primaryKey(),
    /** The same for one browser during one day. It cannot be turned back into a person or an IP. */
    visitor: text().notNull(),
    /** The same for one internet connection during one day. Only used to stop floods. */
    network: text().notNull(),
    path: text().notNull(),
    /** True when the page does not exist. */
    missing: boolean().notNull().default(false),
    /** The site the reader came from. */
    referrer: text(),
    country: text(),
    device: text().notNull(),
    /** Time with the page in front. */
    seconds: integer().notNull().default(0),
    /** How much of the page was seen, from 0 to 100. */
    depth: integer().notNull().default(0),
    at: moment('at').notNull().defaultNow(),
  },
  (table) => [index('views_at').on(table.at), index('views_path').on(table.path), index('views_visitor').on(table.visitor), index('views_network').on(table.network)],
)

/** Something the reader did on a page. */
export const actions = pgTable(
  'actions',
  {
    id: serial().primaryKey(),
    viewId: uuid('view_id').notNull().references(() => views.id, { onDelete: 'cascade' }),
    kind: text({ enum: ['click', 'copy'] }).notNull(),
    /** The address that was clicked or the start of the text that was copied. */
    target: text().notNull(),
    at: moment('at').notNull().defaultNow(),
  },
  (table) => [index('actions_view_id').on(table.viewId)],
)
