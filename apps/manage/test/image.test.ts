import { expect, test } from 'vitest'
import { describe } from '../lib/image'

test('a file name becomes a description only when it says something', () => {
  expect(describe('my-desk_at home.jpg')).toBe('my desk at home')
  expect(describe('a [b].png')).toBe('a b')
  for (const name of ['image.png', 'IMG_2031.HEIC', 'Screenshot 2026-12-26.png', '20261226.jpg']) expect(describe(name)).toBe('')
})
