import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { del, put } from '@vercel/blob'

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024
export const MAX_IMAGE_DIMENSION = 20_000

const ONE_YEAR = 365 * 86_400
const LOCAL_PREFIX = 'http://localhost:4322/uploads/'
const SAFE_NAME = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/

export type ImageFormat = { ext: 'png' | 'jpg' | 'webp' | 'gif' | 'avif'; type: string }

const hasBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)

const uploadsDir = () => resolve(process.cwd(), '.uploads')

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, end))

const isAvif = (bytes: Uint8Array): boolean => {
  if (bytes.length < 12 || ascii(bytes, 4, 8) !== 'ftyp') return false
  const major = ascii(bytes, 8, 12)
  if (major === 'avif' || major === 'avis') return true
  const boxSize = ((bytes[0]! << 24) | (bytes[1]! << 16) | (bytes[2]! << 8) | bytes[3]!) >>> 0
  const limit = Math.min(boxSize, bytes.length, 64)
  for (let offset = 16; offset + 4 <= limit; offset += 4) {
    const brand = ascii(bytes, offset, offset + 4)
    if (brand === 'avif' || brand === 'avis') return true
  }
  return false
}

/** Identifies PNG, JPEG, WebP, GIF or AVIF strictly from the leading magic bytes. */
export function detectImageFormat(bytes: Uint8Array): ImageFormat | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ext: 'png', type: 'image/png' }
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: 'jpg', type: 'image/jpeg' }
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') {
    return { ext: 'webp', type: 'image/webp' }
  }
  if (bytes.length >= 6 && (ascii(bytes, 0, 6) === 'GIF87a' || ascii(bytes, 0, 6) === 'GIF89a')) {
    return { ext: 'gif', type: 'image/gif' }
  }
  if (isAvif(bytes)) return { ext: 'avif', type: 'image/avif' }
  return null
}

/** Parses an image width or height query value as an integer from 1 to 20000. */
export function parseImageDimension(value: string | null): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null
  const size = Number(value)
  return Number.isSafeInteger(size) && size >= 1 && size <= MAX_IMAGE_DIMENSION ? size : null
}

/** Resolves a local upload file name inside apps/manage/.uploads, or null if unsafe. */
export function safeUploadPath(name: string): string | null {
  if (!SAFE_NAME.test(name) || name.includes('..')) return null
  const dir = uploadsDir()
  const file = resolve(dir, name)
  return dirname(file) === dir ? file : null
}

/** Stores an image in Vercel Blob or locally in apps/manage/.uploads and returns its URL. */
export async function saveFile(name: string, bytes: Uint8Array, type: string): Promise<string> {
  if (hasBlob()) {
    const blob = await put(name, Buffer.from(bytes), {
      access: 'public',
      addRandomSuffix: false,
      contentType: type,
      cacheControlMaxAge: ONE_YEAR,
    })
    return blob.url
  }
  if (process.env.VERCEL) {
    throw new Error('BLOB_READ_WRITE_TOKEN or BLOB_STORE_ID must be set on Vercel.')
  }
  const localName = name.startsWith('images/') ? name.slice('images/'.length) : name
  const file = safeUploadPath(localName)
  if (!file) throw new Error('Invalid file name.')
  await mkdir(uploadsDir(), { recursive: true })
  await writeFile(file, bytes)
  return `${LOCAL_PREFIX}${localName}`
}

/** Deletes stored image files from Vercel Blob or the local uploads folder. */
export async function deleteFiles(urls: string[]): Promise<void> {
  if (!urls.length) return
  const local: string[] = []
  const remote: string[] = []
  for (const url of urls) {
    if (url.startsWith(LOCAL_PREFIX)) local.push(url.slice(LOCAL_PREFIX.length))
    else remote.push(url)
  }
  if (local.length && !process.env.VERCEL) {
    for (const raw of local) {
      let decoded: string
      try {
        decoded = decodeURIComponent(raw)
      } catch {
        continue
      }
      const file = safeUploadPath(decoded)
      if (!file) continue
      await unlink(file).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error
      })
    }
  }
  if (remote.length && hasBlob()) await del(remote)
}
