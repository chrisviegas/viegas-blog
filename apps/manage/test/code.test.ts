import { expect, test } from 'vitest'
import { closeBracket } from '../lib/editor/code'
import { nearLines } from '../lib/editor/focus'
import { languageFor } from '../lib/editor/look'
import { post, press, typed } from './write'

test('Enter after an opening fence closes the block', () => {
  expect(press('```js‸', 'Enter')).toBe('```js\n‸\n```')
  expect(press('```mermaid‸', 'Enter')).toBe('```mermaid\n‸\n```')
  expect(press('~~~~‸', 'Enter')).toBe('~~~~\n‸\n~~~~')
  expect(press('- one\n  ```js‸', 'Enter')).toBe('- one\n  ```js\n  ‸\n  ```')
  expect(press('> ```js‸', 'Enter')).toBe('> ```js\n> ‸\n> ```')
})

test('other blocks further down do not confuse it', () => {
  const block = '```py\ncode\n```'
  expect(press(`\`\`\`js‸\n\ntext\n\n${block}`, 'Enter')).toBe(`\`\`\`js\n‸\n\`\`\`\n\ntext\n\n${block}`)
  expect(press('```js‸\n\ntext\n\n```\ncode\n```', 'Enter')).toBe('```js\n‸\n```\n\ntext\n\n```\ncode\n```')
  expect(press(`\`\`\`js‸\nlet a\n\`\`\`\n\n${block}`, 'Enter')).toBe(`\`\`\`js\n‸\nlet a\n\`\`\`\n\n${block}`)
  expect(press('```js‸\nlet a\n```\n\n```\ncode\n```', 'Enter')).toBe('```js\n‸\nlet a\n```\n\n```\ncode\n```')
  expect(press(`${block}\n\n\`\`\`js‸`, 'Enter')).toBe(`${block}\n\n\`\`\`js\n‸\n\`\`\``)
})

test('Enter after a closing fence is a plain Enter', () => {
  expect(press('```js\nlet a\n```‸', 'Enter')).toBeNull()
  expect(press('```js\nlet a\n```‸\n\n```py\nb\n```', 'Enter')).toBeNull()
})

test('Enter in code keeps the indentation', () => {
  expect(press('```js\n  let a‸\n```', 'Enter')).toBe('```js\n  let a\n  ‸\n```')
  expect(press('```js\nif (a) {‸\n```', 'Enter')).toBe('```js\nif (a) {\n  ‸\n```')
  expect(press('```js\nif (a) {‸}\n```', 'Enter')).toBe('```js\nif (a) {\n  ‸\n}\n```')
  expect(press('```py\ndef a():‸\n```', 'Enter')).toBe('```py\ndef a():\n  ‸\n```')
  expect(press('> ```js\n> let a‸\n> ```', 'Enter')).toBe('> ```js\n> let a\n> ‸\n> ```')
  expect(press('```\n- a‸\n```', 'Enter')).toBe('```\n- a\n‸\n```')
})

test('a closing bracket goes back one level', () => {
  const close = (marked: string) => typed((state) => closeBracket(state, state.selection.main.from, state.selection.main.to, '}'), marked)
  expect(close('```js\nif (a) {\n  b\n  ‸\n```')).toBe('```js\nif (a) {\n  b\n}‸\n```')
  expect(close('```js\nif (a) {\n  ‸\n```')).toBe('```js\nif (a) {\n}‸\n```')
  expect(close('```js\n  if (a) {\n    b\n  ‸\n```')).toBeNull()
  expect(close('  ‸')).toBeNull()
})

test('Tab indents inside code', () => {
  expect(press('```js\n‸a\n```', 'Tab')).toBe('```js\n  ‸a\n```')
  expect(press('```js\n«a\nb»\n```', 'Tab')).toBe('```js\n  «a\n  b»\n```')
  expect(press('```js\n  «a\n  b»\n```', 'Shift-Tab')).toBe('```js\n«a\nb»\n```')
  expect(press('```go\n‸a\n```', 'Tab')).toBe('```go\n\t‸a\n```')
  expect(press('```py\nif a:\n    b\n‸\n```', 'Tab')).toBe('```py\nif a:\n    b\n    ‸\n```')
  expect(press('```js\na‸\n```', 'Shift-Tab')).toBe('```js\na‸\n```')
  expect(press('```\n‸\n```', 'Tab')).toBe('```\n  ‸\n```')
  expect(press('```js\n‸', 'Tab')).toBe('```js\n  ‸')
  expect(press('```js‸\n```', 'Tab')).toBeNull()
})

test('the language comes from the first word of the fence', () => {
  expect(languageFor('js')?.name).toBe('JavaScript')
  expect(languageFor('TS {1,3}')?.name).toBe('TypeScript')
  expect(languageFor('js{1}')?.name).toBe('JavaScript')
  expect(languageFor('rs')?.name).toBe('Rust')
  for (const name of ['mermaid', 'text', '']) expect(languageFor(name)).toBeNull()
})

test('a code block counts as one paragraph', () => {
  expect(nearLines(post('one\n\n```js\na\n\nb‸\n```\n\ntwo'))).toEqual([3, 7])
  expect(nearLines(post('one\n\ntwo\nthree‸\n\nfour'))).toEqual([3, 4])
})
