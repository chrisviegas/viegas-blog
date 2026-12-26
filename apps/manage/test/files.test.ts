import { expect, test } from 'vitest'
import { SearchQuery } from '@codemirror/search'
import { insertText, readText } from '../lib/editor/files'
import { matchFrom } from '../lib/editor/find'
import { imagesIn, previewSize } from '../lib/editor/images'
import { post, typed } from './write'

const insert = (marked: string, text: string) => typed((state) => insertText(state, state.selection.main.head, text), marked)

test('a text file is read, with one kind of line ending', async () => {
  expect(await readText(new File(['\uFEFF# Título\r\n\r\nwords\r\n'], 'post.md'))).toBe('# Título\n\nwords')
  expect(await readText(new File(['a'], 'NOTE.TXT'))).toBe('a')
})

test('big files and files that are not text are refused', async () => {
  await expect(readText(new File(['a'.repeat(1024 * 1024 + 1)], 'a.md'))).rejects.toThrow('This file is over 1 MB.')
  await expect(readText(new File([new Uint8Array([0xff, 0xfe, 0x00])], 'a.md'))).rejects.toThrow("This file isn't text.")
  await expect(readText(new File(['a\0b'], 'a.txt'))).rejects.toThrow("This file isn't text.")
  await expect(readText(new File(['a'], 'a.pdf'))).rejects.toThrow('Only images and .md or .txt files can be added.')
})

test('the text of a file becomes the post, or a part of it', () => {
  expect(insert('‸', '# Hi\n\nwords')).toBe('# Hi\n\nwords‸')
  expect(insert('  \n‸', '# Hi')).toBe('# Hi‸')
  expect(insert('on‸e\n\ntwo', 'file')).toBe('one\n\nfile‸\n\ntwo')
  expect(insert('one\n‸\ntwo', 'file')).toBe('one\n\nfile‸\n\ntwo')
  expect(insert('one\n\n‸', 'file')).toBe('one\n\nfile‸')
})

test('images outside code have a preview with their size', () => {
  const state = post('‸![a](https://x.com/a-1200x800.webp "words")\n\n```\n![b](https://x.com/b.png)\n```\n\n![Adding image 1…]()')
  expect(imagesIn(state)).toEqual([{ src: 'https://x.com/a-1200x800.webp', at: state.doc.line(1).to }])
  expect(previewSize('https://x.com/a-1200x800.webp')).toEqual({ width: 270, height: 180 })
  expect(previewSize('https://x.com/a-60x40.webp')).toEqual({ width: 60, height: 40 })
  expect(previewSize('https://x.com/a.webp')).toBeNull()
})

test('find starts over from the top', () => {
  const state = post('‸one two one')
  const query = new SearchQuery({ search: 'ONE', literal: true })
  expect(matchFrom(state, query, 1)).toEqual({ from: 8, to: 11 })
  expect(matchFrom(state, query, 9)).toEqual({ from: 0, to: 3 })
  expect(matchFrom(state, new SearchQuery({ search: 'x' }), 0)).toBeNull()
})
