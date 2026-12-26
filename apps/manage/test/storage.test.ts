import { expect, test } from 'vitest'
import { detectImageFormat, parseImageDimension, safeUploadPath, saveFile } from '../lib/storage'

const bytesOf = (text: string) => new TextEncoder().encode(text)

test('accepts PNG, JPEG, WebP, GIF and AVIF magic bytes', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0])
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50])
  const gif87 = bytesOf('GIF87a\x01\x00')
  const gif89 = bytesOf('GIF89a\x01\x00')
  const avifMajor = new Uint8Array([
    0x00, 0x00, 0x00, 0x10, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66, 0x00, 0x00, 0x00, 0x00,
  ])
  const avifCompat = new Uint8Array([
    0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x69, 0x66, 0x31, 0x00, 0x00, 0x00, 0x00,
    0x6d, 0x69, 0x66, 0x31, 0x61, 0x76, 0x69, 0x66,
  ])

  expect(detectImageFormat(png)).toEqual({ ext: 'png', type: 'image/png' })
  expect(detectImageFormat(jpeg)).toEqual({ ext: 'jpg', type: 'image/jpeg' })
  expect(detectImageFormat(webp)).toEqual({ ext: 'webp', type: 'image/webp' })
  expect(detectImageFormat(gif87)).toEqual({ ext: 'gif', type: 'image/gif' })
  expect(detectImageFormat(gif89)).toEqual({ ext: 'gif', type: 'image/gif' })
  expect(detectImageFormat(avifMajor)).toEqual({ ext: 'avif', type: 'image/avif' })
  expect(detectImageFormat(avifCompat)).toEqual({ ext: 'avif', type: 'image/avif' })
})

test('rejects SVG and non-image payloads', () => {
  const wav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45])
  const mp4 = new Uint8Array([
    0x00, 0x00, 0x00, 0x10, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32, 0x00, 0x00, 0x00, 0x00,
  ])
  for (const sample of [
    new Uint8Array(0),
    new Uint8Array([0x89, 0x50, 0x4e]),
    bytesOf('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
    bytesOf('<?xml version="1.0"?><svg></svg>'),
    bytesOf('<!doctype html><html></html>'),
    bytesOf('plain text'),
    wav,
    mp4,
  ]) {
    expect(detectImageFormat(sample)).toBeNull()
  }
})

test('validates image width and height integers from 1 to 20000', () => {
  expect(parseImageDimension('1')).toBe(1)
  expect(parseImageDimension('1200')).toBe(1200)
  expect(parseImageDimension('20000')).toBe(20_000)

  for (const bad of [null, '', '0', '-1', '20001', '10.5', '010', '10px', ' 10', 'NaN', 'Infinity']) {
    expect(parseImageDimension(bad)).toBeNull()
  }
})

test('rejects unsafe local upload paths', () => {
  expect(safeUploadPath('0b6f0c1e-1111-4222-a333-444455556666-800x600.png')).not.toBeNull()
  for (const bad of ['', '.', '..', '../package.json', 'a/b.png', 'a\\b.png', '.env', 'a..b.png', 'a\0.png']) {
    expect(safeUploadPath(bad)).toBeNull()
  }
})

test('refuses local disk fallback on Vercel without blob credentials', async () => {
  const prevVercel = process.env.VERCEL
  const prevToken = process.env.BLOB_READ_WRITE_TOKEN
  const prevStore = process.env.BLOB_STORE_ID
  process.env.VERCEL = '1'
  delete process.env.BLOB_READ_WRITE_TOKEN
  delete process.env.BLOB_STORE_ID
  try {
    await expect(saveFile('images/test-1x1.png', new Uint8Array([1, 2, 3]), 'image/png')).rejects.toThrow()
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL
    else process.env.VERCEL = prevVercel
    if (prevToken === undefined) delete process.env.BLOB_READ_WRITE_TOKEN
    else process.env.BLOB_READ_WRITE_TOKEN = prevToken
    if (prevStore === undefined) delete process.env.BLOB_STORE_ID
    else process.env.BLOB_STORE_ID = prevStore
  }
})
