/** `One SQLite file` becomes `one-sqlite-file`. Empty when nothing can be used. */
export function slugify(title: string): string {
  const words = title.normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase()
  return words.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '')
}
