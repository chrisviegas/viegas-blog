import { expect, test } from 'vitest'
import { BOLD, CODE, ITALIC, pasteLink, STRIKE, toggleLink, toggleMark, wrapTyped, type Mark } from '../lib/editor/marks'
import { edit, typed } from './write'

const toggle = (mark: Mark, marked: string) => edit(toggleMark(mark), marked)

test('a mark goes around the selection and comes off again', () => {
  for (const [mark, open] of [[BOLD, '**'], [ITALIC, '*'], [STRIKE, '~~'], [CODE, '`']] as const) {
    expect(toggle(mark, 'some «few words» here')).toBe(`some ${open}«few words»${open} here`)
    expect(toggle(mark, `some ${open}«few words»${open} here`)).toBe('some «few words» here')
    expect(toggle(mark, `some «${open}few words${open}» here`)).toBe('some «few words» here')
  }
})

test('spaces at the ends of the selection stay outside the marks', () => {
  expect(toggle(BOLD, 'some« word »here')).toBe('some **«word»** here')
  expect(toggle(BOLD, 'a «  » b')).toBe('a «  » b')
})

test('without a selection the word at the cursor takes the mark', () => {
  expect(toggle(BOLD, 'one tw‸o three')).toBe('one **tw‸o** three')
  expect(toggle(BOLD, 'one **tw‸o** three')).toBe('one tw‸o three')
  expect(toggle(BOLD, 'one two‸ three')).toBe('one **two**‸ three')
  expect(toggle(BOLD, 'one **two**‸ three')).toBe('one two‸ three')
  expect(toggle(ITALIC, "don'‸t")).toBe("*don'‸t*")
  expect(toggle(BOLD, '‸ação')).toBe('**‸ação**')
})

test('the same key starts and ends a phrase', () => {
  expect(toggle(BOLD, 'one ‸')).toBe('one **‸**')
  expect(toggle(BOLD, 'one **‸**')).toBe('one ‸')
  expect(toggle(BOLD, 'one **two three‸**')).toBe('one **two three**‸')
  expect(toggle(ITALIC, '**‸**')).toBe('***‸***')
  expect(toggle(ITALIC, '***‸***')).toBe('**‸**')
})

test('bold and italic live together', () => {
  expect(toggle(ITALIC, '**«word»**')).toBe('***«word»***')
  expect(toggle(BOLD, '***«word»***')).toBe('*«word»*')
  expect(toggle(BOLD, '«a **b** c»')).toBe('**«a b c»**')
  expect(toggle(BOLD, 'a *b «c* d» e')).toBe('a **«*b c* d»** e')
})

test('each line of a selection takes its own marks, after the bullets', () => {
  expect(toggle(BOLD, '«- one\n- [ ] two\n\n> three\n# four»')).toBe('- **«one**\n- [ ] **two**\n\n> **three**\n# **four»**')
  expect(toggle(BOLD, '- **«one**\n- **two»**')).toBe('- «one\n- two»')
  expect(toggle(BOLD, '- **«one**\n- two»')).toBe('- **«one**\n- **two»**')
})

test('tables, rules and code keep their shape', () => {
  expect(toggle(BOLD, '«| a | b |\n| --- | --- |\n| c | d |»')).toBe('| **«a** | **b** |\n| --- | --- |\n| **c** | **d»** |')
  expect(toggle(BOLD, '```js\n«let a»\n```')).toBe('```js\n«let a»\n```')
  expect(toggle(BOLD, '```js\nle‸t a\n```')).toBe('```js\nle‸t a\n```')
  expect(toggle(BOLD, '«---»')).toBe('«---»')
  expect(toggle(BOLD, '‸- one')).toBe('‸- one')
})

test('marks go around code and addresses, never inside', () => {
  expect(toggle(BOLD, 'a `co‸de` b')).toBe('a **`co‸de`** b')
  expect(toggle(BOLD, 'see https://exa‸mple.com now')).toBe('see **https://exa‸mple.com** now')
  expect(toggle(BOLD, '[words](https://exa‸mple.com)')).toBe('**[words](https://exa‸mple.com)**')
  expect(toggle(BOLD, '[wo‸rds](https://a.com)')).toBe('[**wo‸rds**](https://a.com)')
})

test('code with backticks inside gets more of them outside', () => {
  expect(toggle(CODE, '«a`b»')).toBe('``«a`b»``')
  expect(toggle(CODE, '«`b»')).toBe('`` «`b» ``')
})

test('a link is made and taken away', () => {
  expect(edit(toggleLink, 'my «blog post» here')).toBe('my [blog post](‸) here')
  expect(edit(toggleLink, 'my bl‸og here')).toBe('my [blog](‸) here')
  expect(edit(toggleLink, 'my ‸')).toBe('my [‸]()')
  expect(edit(toggleLink, 'my [‸]()')).toBe('my ‸')
  expect(edit(toggleLink, '«https://a.com/b»')).toBe('[‸](https://a.com/b)')
  expect(edit(toggleLink, 'my [bl‸og](https://a.com) here')).toBe('my bl‸og here')
  expect(edit(toggleLink, 'my [blog](https://a.com‸) here')).toBe('my [blog](https://a.com)‸ here')
  expect(edit(toggleLink, 'my [blog](‸) here')).toBe('my blog‸ here')
  expect(edit(toggleLink, '«one\n\ntwo»')).toBe('«one\n\ntwo»')
  expect(edit(toggleLink, '```\nco‸de\n```')).toBe('```\nco‸de\n```')
  expect(edit(toggleLink, 'text[^‸1]')).toBe('text[^‸1]')
})

test('an address pasted over words makes a link', () => {
  const paste = (address: string, marked: string) => typed((state) => pasteLink(state, address), marked)
  expect(paste('https://a.com\n', 'my «blog» here')).toBe('my [blog](https://a.com)‸ here')
  expect(paste('www.a.com', '«blog»')).toBe('[blog](https://www.a.com)‸')
  expect(paste('https://a.com/x_(y)', '«blog»')).toBe('[blog](https://a.com/x_%28y%29)‸')
  expect(paste('https://a.com is good', '«blog»')).toBeNull()
  expect(paste('words', '«blog»')).toBeNull()
  expect(paste('https://a.com', 'blog‸')).toBeNull()
  expect(paste('https://b.com', '«https://a.com»')).toBeNull()
  expect(paste('https://b.com', '[«blog»](https://a.com)')).toBeNull()
  expect(paste('https://b.com', '`«blog»`')).toBe('[`blog`](https://b.com)‸')
  expect(paste('https://b.com', '```\n«blog»\n```')).toBeNull()
  expect(paste('https://b.com', '«one\ntwo»')).toBeNull()
})

test('typing a mark over a selection wraps it', () => {
  const type = (text: string, marked: string) => typed((state) => wrapTyped(state, text), marked)
  expect(type('*', 'a «word» b')).toBe('a *«word»* b')
  expect(type('*', 'a *«word»* b')).toBe('a **«word»** b')
  expect(type('_', '«word»')).toBe('_«word»_')
  expect(type('~', '«word»')).toBe('~«word»~')
  expect(type('`', '«word»')).toBe('`«word»`')
  expect(type('[', '«word»')).toBe('[«word»]')
  expect(type('(', '«word »b')).toBe('(«word») b')
  expect(type('"', '«one\ntwo»')).toBe('"«one\ntwo»"')
  expect(type('*', '«- one\n- two»')).toBe('- *«one*\n- *two»*')
  expect(type('a', '«word»')).toBeNull()
  expect(type('*', 'word‸')).toBeNull()
})
