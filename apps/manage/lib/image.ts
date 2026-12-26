const LONGEST = 2000
const QUALITY = 0.85

/** Raised when an image cannot be used. The message is meant for the writer. */
export class ImageError extends Error {}

const encode = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY))

/** Makes a big photo small enough for the web. Moving GIFs are left as they are. */
async function shrink(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new ImageError("This file isn't an image the browser can open.")
  })
  const scale = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  if (file.type === 'image/gif') return { blob: file, width: bitmap.width, height: bitmap.height }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  const webp = await encode(canvas, 'image/webp')
  const blob = webp?.type === 'image/webp' ? webp : await encode(canvas, 'image/jpeg')
  if (!blob) throw new ImageError('The browser could not read this image.')
  const keep = scale === 1 && file.size <= blob.size && /^image\/(png|jpeg|webp|avif)$/.test(file.type)
  return { blob: keep ? file : blob, width, height }
}

/** Shrinks and uploads an image of a post, or of a project when there is no post. Returns its address. */
export async function uploadImage(postId: string | null, file: File): Promise<string> {
  const { blob, width, height } = await shrink(file)
  const query = new URLSearchParams({ width: String(width), height: String(height) })
  if (postId) query.set('post', postId)
  const response = await fetch(`/api/images?${query}`, { method: 'POST', body: blob }).catch(() => null)
  if (response?.ok) return ((await response.json()) as { url: string }).url
  if (response?.status === 413) throw new ImageError('This image is over 4 MB.')
  if (response?.status === 401) throw new ImageError('Your session ended. Enter the code again and add the image after that.')
  throw new ImageError("The image wasn't uploaded. Try again.")
}

/** `holiday-photo.jpg` becomes `holiday photo`. Names a screenshot tool makes up say nothing, so they are dropped. */
export function describe(name: string): string {
  const words = name.replace(/\.\w+$/, '').replace(/[-_[\]\s]+/g, ' ').trim()
  return /^(image|img|screenshot|captura|clipboard|dsc|pxl)\b|^[\d\s.:]*$/i.test(words) ? '' : words
}
